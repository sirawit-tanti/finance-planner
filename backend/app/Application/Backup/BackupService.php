<?php

declare(strict_types=1);

namespace App\Application\Backup;

use App\Models\User;
use Illuminate\Database\QueryException;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Full backup / restore of one user's data.
 *
 * Restore must stay visible to the user's OTHER devices, which only learn about changes through
 * server_seq. So nothing is hard-deleted: every live row is first tombstoned, then each row of the
 * backup is revived (or inserted) with version + 1 and a new server_seq. All in ONE transaction:
 * if anything is refused (a constraint, a clash with another user's ids) the old data is untouched.
 */
final class BackupService
{
    public const VERSION = 1;
    private const MAX_ROWS = 200_000;
    private const JSON_FLAGS = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR;

    /** @return array<string, mixed> */
    public function export(): array
    {
        $userId = (string) Auth::id();
        $tables = [];

        foreach (BackupSchema::TABLES as $table => $columns) {
            $tables[$table] = DB::table($table)
                ->where('user_id', $userId)->whereNull('deleted_at')
                ->orderBy('created_at')->orderBy('id')
                ->get($columns)
                ->map(static fn (object $row): array => (array) $row)
                ->all();
        }

        $settings = DB::table('user_settings')->where('user_id', $userId)->first(BackupSchema::SETTINGS);
        $scenarios = DB::table('scenarios')->where('user_id', $userId)->orderBy('created_at')->orderBy('id')
            ->get(['id', 'name', 'changes'])
            ->map(static fn (object $row): array => [
                'id' => $row->id,
                'name' => $row->name,
                'changes' => json_decode((string) $row->changes, true) ?? [],
            ])->all();

        $settings = $settings === null ? null : (array) $settings;

        return [
            'schema_version' => self::VERSION,
            'app' => 'finance-planner',
            'exported_at' => now()->toIso8601String(),
            'checksum' => $this->checksum($tables, $settings, $scenarios),
            'tables' => $tables,
            'settings' => $settings,
            'scenarios' => $scenarios,
        ];
    }

    /**
     * @param array<string, mixed> $backup decoded from the RAW request body
     * @return array<string, int> rows restored per table
     */
    public function restore(array $backup): array
    {
        $this->validate($backup);

        $userId = (string) Auth::id();
        $tables = $backup['tables'];
        $scenarios = $backup['scenarios'] ?? [];
        $settings = $backup['settings'] ?? null;

        try {
            return DB::transaction(function () use ($userId, $tables, $scenarios, $settings): array {
                User::query()->whereKey($userId)->lockForUpdate()->first(); // one restore at a time

                $this->assertNoForeignIds($userId, $tables, $scenarios);

                foreach (array_keys(BackupSchema::TABLES) as $table) {
                    DB::table($table)->where('user_id', $userId)->whereNull('deleted_at')->update([
                        'deleted_at' => now(),
                        'updated_at' => now(),
                        'version' => DB::raw('version + 1'),
                        'server_seq' => DB::raw("nextval('sync_server_seq')"),
                    ]);
                }

                $counts = [];
                foreach (BackupSchema::TABLES as $table => $columns) {
                    $counts[$table] = $this->upsert($userId, $table, $columns, $tables[$table]);
                }

                if (is_array($settings)) {
                    DB::table('user_settings')->where('user_id', $userId)
                        ->update(Arr::only($settings, BackupSchema::SETTINGS) + ['updated_at' => now()]);
                }

                DB::table('scenarios')->where('user_id', $userId)->delete();
                foreach ($scenarios as $scenario) {
                    DB::table('scenarios')->insert([
                        'id' => $scenario['id'],
                        'user_id' => $userId,
                        'name' => $scenario['name'],
                        'changes' => json_encode($scenario['changes'] ?? [], self::JSON_FLAGS),
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }
                $counts['scenarios'] = count($scenarios);

                DB::table('forecast_snapshots')->where('user_id', $userId)->delete();
                User::query()->whereKey($userId)->increment('data_version');

                return $counts;
            });
        } catch (QueryException) {
            throw ValidationException::withMessages(['backup' => ['กู้คืนไม่ได้ ข้อมูลในไฟล์ไม่ตรงกับเงื่อนไขของระบบ ข้อมูลเดิมยังอยู่ครบ']]);
        }
    }

    /** @param array<string, mixed> $backup */
    private function validate(array $backup): void
    {
        $fail = static fn (string $message) => throw ValidationException::withMessages(['backup' => [$message]]);

        if (($backup['schema_version'] ?? null) !== self::VERSION) {
            $fail('ไฟล์สำรองนี้เป็นเวอร์ชันที่ระบบไม่รองรับ');
        }
        if (! is_array($backup['tables'] ?? null) || ! is_string($backup['checksum'] ?? null)) {
            $fail('ไฟล์สำรองไม่ถูกต้อง');
        }

        $rows = 0;
        foreach (BackupSchema::TABLES as $table => $columns) {
            if (! isset($backup['tables'][$table]) || ! is_array($backup['tables'][$table])) {
                $fail("ไฟล์สำรองขาดข้อมูลของ {$table}");
            }
            foreach ($backup['tables'][$table] as $row) {
                if (! is_array($row) || ! isset($row['id']) || ! is_string($row['id']) || ! Str::isUuid($row['id'])) {
                    $fail("ไฟล์สำรองมีแถวที่ไม่ถูกต้องใน {$table}");
                }
            }
            $rows += count($backup['tables'][$table]);
        }
        if ($rows > self::MAX_ROWS) {
            $fail('ไฟล์สำรองใหญ่เกินไป');
        }

        $scenarios = $backup['scenarios'] ?? [];
        if (! is_array($scenarios)) {
            $fail('ไฟล์สำรองไม่ถูกต้อง');
        }
        foreach ($scenarios as $scenario) {
            if (! is_array($scenario) || ! is_string($scenario['id'] ?? null) || ! Str::isUuid($scenario['id']) || ! is_string($scenario['name'] ?? null)) {
                $fail('ไฟล์สำรองมีสถานการณ์ที่ไม่ถูกต้อง');
            }
        }

        $expected = $this->checksum($backup['tables'], $backup['settings'] ?? null, $scenarios);
        if (! hash_equals($expected, $backup['checksum'])) {
            $fail('ไฟล์สำรองเสียหายหรือถูกแก้ไข (Checksum ไม่ตรง)');
        }
    }

    /** @param array<string, mixed> $tables @param list<array<string, mixed>> $scenarios */
    private function assertNoForeignIds(string $userId, array $tables, array $scenarios): void
    {
        $groups = $tables + ['scenarios' => $scenarios];

        foreach ($groups as $table => $rows) {
            $ids = array_column($rows, 'id');
            foreach (array_chunk($ids, 1000) as $chunk) {
                if (DB::table($table)->whereIn('id', $chunk)->where('user_id', '!=', $userId)->exists()) {
                    throw ValidationException::withMessages(['backup' => ['ไฟล์สำรองนี้มีข้อมูลที่เป็นของผู้ใช้อื่น กู้คืนข้ามบัญชีไม่ได้']]);
                }
            }
        }
    }

    /**
     * @param list<string> $columns
     * @param list<array<string, mixed>> $rows
     */
    private function upsert(string $userId, string $table, array $columns, array $rows): int
    {
        $existing = array_flip(DB::table($table)->where('user_id', $userId)->pluck('id')->all());
        $data = array_values(array_diff($columns, ['id']));

        foreach ($rows as $row) {
            $values = Arr::only($row, $data);

            if (isset($existing[$row['id']])) {
                DB::table($table)->where('id', $row['id'])->where('user_id', $userId)->update($values + [
                    'deleted_at' => null,
                    'updated_at' => now(),
                    'version' => DB::raw('version + 1'),
                    'server_seq' => DB::raw("nextval('sync_server_seq')"),
                ]);
            } else {
                DB::table($table)->insert($values + [
                    'id' => $row['id'],
                    'user_id' => $userId,
                    'version' => 1,
                    'server_seq' => DB::raw("nextval('sync_server_seq')"),
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        }

        return count($rows);
    }

    /** @param array<string, mixed> $tables @param array<string, mixed>|null $settings @param list<mixed> $scenarios */
    private function checksum(array $tables, ?array $settings, array $scenarios): string
    {
        return 'sha256:' . hash('sha256', json_encode([$tables, $settings, $scenarios], self::JSON_FLAGS));
    }
}