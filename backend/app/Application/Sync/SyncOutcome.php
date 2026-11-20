<?php

declare(strict_types=1);

namespace App\Application\Sync;

use RuntimeException;

/**
 * Thrown by the op handler for a result that is not "applied".
 * Thrown inside the DB transaction, so every write of that op is rolled back.
 *
 * Note: Exception already has a $code property, so ours is named $reason.
 */
final class SyncOutcome extends RuntimeException
{
    public const CONFLICT = 'conflict';
    public const REJECTED = 'rejected';

    /**
     * @param array<string, list<string>> $errors
     * @param array<string, mixed>|null   $serverRow the server's current version of the row (conflicts)
     */
    private function __construct(
        public readonly string $status,
        public readonly string $reason,
        string $message,
        public readonly array $errors = [],
        public readonly ?array $serverRow = null,
    ) {
        parent::__construct($message);
    }

    /** @param array<string, mixed>|null $serverRow */
    public static function conflict(string $reason, string $message, ?array $serverRow = null): self
    {
        return new self(self::CONFLICT, $reason, $message, [], $serverRow);
    }

    /** @param array<string, list<string>> $errors */
    public static function rejected(string $reason, string $message, array $errors = []): self
    {
        return new self(self::REJECTED, $reason, $message, $errors);
    }
}