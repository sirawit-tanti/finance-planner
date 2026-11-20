<?php

declare(strict_types=1);

namespace App\Application\Sync;

use App\Models\SyncOperation;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Processes a batch of client operations in order, each in its OWN database transaction.
 *
 *  - an op_id seen before returns the stored result (a retry after a dropped connection never repeats work)
 *  - an applied op and its sync_operations record are written in the same transaction
 *  - after a conflict/rejection, later ops on the same entity in the batch are "blocked":
 *    they must not be applied on top of a state the client never saw
 */
final class SyncPushService
{
    public function __construct(private readonly SyncOpHandler $handler)
    {
    }

    /**
     * @param list<array<string, mixed>> $ops
     * @return list<array<string, mixed>>
     */
    public function push(string $deviceId, array $ops): array
    {
        $results = [];
        $failed = [];

        foreach ($ops as $op) {
            $result = $this->process($deviceId, $op, $failed);
            if ($result['status'] !== 'applied') {
                $failed[(string) $op['entity_id']] = true;
            }
            $results[] = $result;
        }

        return $results;
    }

    /**
     * @param array<string, mixed> $op
     * @param array<string, true>  $failed entity ids that already failed in this batch
     * @return array<string, mixed>
     */
    private function process(string $deviceId, array $op, array $failed): array
    {
        $stored = SyncOperation::query()->where('op_id', $op['op_id'])->first();
        if ($stored !== null) {
            return $this->replay($stored);
        }

        if (isset($failed[(string) $op['entity_id']])) {
            return $this->remember($deviceId, $op, $this->result(
                $op, 'conflict', null, 'blocked', 'ข้ามไป เพราะรายการก่อนหน้าของข้อมูลเดียวกันไม่สำเร็จ'
            ));
        }

        try {
            return DB::transaction(function () use ($deviceId, $op): array {
                $result = $this->result($op, 'applied', $this->handler->handle($op));
                $this->insert($deviceId, $op, $result);

                return $result;
            });
        } catch (SyncOutcome $e) {
            $result = $this->result($op, $e->status, $e->serverRow, $e->reason, $e->getMessage(), $e->errors);
        } catch (ValidationException $e) {
            $result = $this->result($op, 'rejected', null, 'validation', 'ข้อมูลไม่ผ่านการตรวจสอบ', $e->errors());
        } catch (UniqueConstraintViolationException $e) {
            // The same op_id arrived twice at the same moment: the other request won, return its result.
            $winner = SyncOperation::query()->where('op_id', $op['op_id'])->first();
            if ($winner === null) {
                throw $e;
            }

            return $this->replay($winner);
        }

        return $this->remember($deviceId, $op, $result);
    }

    /**
     * @param array<string, mixed>      $op
     * @param array<string, mixed>|null $row
     * @param array<string, list<string>> $errors
     * @return array<string, mixed>
     */
    private function result(
        array $op,
        string $status,
        ?array $row = null,
        ?string $code = null,
        ?string $message = null,
        array $errors = [],
    ): array {
        $result = [
            'op_id' => $op['op_id'],
            'entity' => $op['entity'],
            'entity_id' => $op['entity_id'],
            'action' => $op['action'],
            'status' => $status,
            'server_row' => $row,
        ];
        if ($code !== null) {
            $result['code'] = $code;
        }
        if ($message !== null) {
            $result['message'] = $message;
        }
        if ($errors !== []) {
            $result['errors'] = $errors;
        }

        return $result;
    }

    /** Stores a conflict / rejection (its own transaction: the business writes were already rolled back). */
    private function remember(string $deviceId, array $op, array $result): array
    {
        try {
            DB::transaction(fn () => $this->insert($deviceId, $op, $result));
        } catch (UniqueConstraintViolationException $e) {
            $winner = SyncOperation::query()->where('op_id', $op['op_id'])->first();
            if ($winner === null) {
                throw $e;
            }

            return $this->replay($winner);
        }

        return $result;
    }

    private function insert(string $deviceId, array $op, array $result): void
    {
        (new SyncOperation())->fill([
            'op_id' => $op['op_id'],
            'device_id' => $deviceId,
            'entity' => $op['entity'],
            'entity_id' => $op['entity_id'],
            'action' => $op['action'],
            'status' => $result['status'],
            'response' => $result,
        ])->save();
    }

    /** @return array<string, mixed> */
    private function replay(SyncOperation $stored): array
    {
        return ($stored->response ?? []) + ['replayed' => true];
    }
}