<?php

namespace App\Console\Commands;

use App\Models\SyncOperation;
use Illuminate\Console\Command;

class PruneSyncOperations extends Command
{
    protected $signature = 'sync:prune {--days=180 : Keep operations newer than this many days}';

    protected $description = 'Delete old idempotency records (sync_operations)';

    public function handle(): int
    {
        $days = max(1, (int) $this->option('days'));

        $deleted = SyncOperation::withoutGlobalScopes()
            ->where('created_at', '<', now()->subDays($days))
            ->delete();

        $this->info("Deleted {$deleted} sync operations older than {$days} days.");

        return self::SUCCESS;
    }
}