<?php

declare(strict_types=1);

namespace App\Application\Sync;

use App\Http\Resources\ModelResource;
use App\Models\User;
use App\Models\UserSetting;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Auth;

/**
 * Everything that changed after a cursor (server_seq), tombstones included.
 *
 * server_seq is taken from a sequence BEFORE a transaction commits, so a row with a smaller
 * number can become visible after a row with a larger one. The returned next_cursor therefore
 * stops just below the earliest "fresh" row (updated in the last 10 seconds): fresh rows are
 * sent again on the next pull (the client keeps the higher version), nothing is skipped.
 */
final class SyncPullService
{
    public const RECENT_SECONDS = 10;

    /** @return array<string, mixed> */
    public function pull(int $cursor, int $limit): array
    {
        $rows = [];
        foreach (SyncEntityRegistry::PULLABLE as $entity => $model) {
            $found = $model::withTrashed()
                ->where('server_seq', '>', $cursor)
                ->orderBy('server_seq')
                ->limit($limit + 1)
                ->get();

            foreach ($found as $row) {
                $rows[] = ['entity' => $entity, 'model' => $row];
            }
        }

        // server_seq is one global sequence, so it orders rows of different tables too. Each table
        // contributed its $limit + 1 smallest rows, so the $limit smallest overall are all present.
        usort($rows, static fn (array $a, array $b): int => $a['model']->server_seq <=> $b['model']->server_seq);

        $hasMore = count($rows) > $limit;
        $page = array_slice($rows, 0, $limit);
        $settings = UserSetting::query()->first();

        return [
            'changes' => array_map(fn (array $r): array => $this->change($r['entity'], $r['model']), $page),
            'next_cursor' => $this->nextCursor($cursor, $page, $hasMore),
            'has_more' => $hasMore,
            'data_version' => (int) User::query()->whereKey(Auth::id())->value('data_version'),
            'settings' => $settings === null ? null : (new ModelResource($settings))->resolve(),
            'server_time' => now()->toIso8601String(),
        ];
    }

    /** @param list<array{entity: string, model: Model}> $page */
    private function nextCursor(int $cursor, array $page, bool $hasMore): int
    {
        if ($page === []) {
            return $cursor;
        }

        $last = (int) $page[count($page) - 1]['model']->server_seq;
        if ($hasMore) {
            return $last; // the client asks again immediately
        }

        $threshold = now()->subSeconds(self::RECENT_SECONDS);
        $minFresh = null;
        foreach ($page as $r) {
            $updated = $r['model']->updated_at;
            if ($updated !== null && $updated->greaterThanOrEqualTo($threshold)) {
                $seq = (int) $r['model']->server_seq;
                $minFresh = $minFresh === null ? $seq : min($minFresh, $seq);
            }
        }
        if ($minFresh === null) {
            return $last;
        }

        $safe = $cursor;
        foreach ($page as $r) {
            $seq = (int) $r['model']->server_seq;
            if ($seq < $minFresh) {
                $safe = max($safe, $seq);
            }
        }

        return $safe;
    }

    /** @return array<string, mixed> */
    private function change(string $entity, Model $model): array
    {
        return [
            'entity' => $entity,
            'id' => $model->getKey(),
            'version' => (int) $model->version,
            'server_seq' => (int) $model->server_seq,
            'deleted' => $model->deleted_at !== null,
            'data' => (new ModelResource($model))->resolve(),
        ];
    }
}