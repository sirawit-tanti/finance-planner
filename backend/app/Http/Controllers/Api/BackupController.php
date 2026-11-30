<?php

namespace App\Http\Controllers\Api;

use App\Application\Backup\BackupService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use JsonException;

class BackupController extends Controller
{
    public function export(BackupService $service): JsonResponse
    {
        return response()->json($service->export());
    }

    /**
     * The body is read RAW: Laravel's TrimStrings / ConvertEmptyStringsToNull middleware would otherwise
     * change the text of the backup and break its checksum (and the user's data).
     */
    public function restore(Request $request, BackupService $service): JsonResponse
    {
        try {
            $decoded = json_decode($request->getContent(), true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw ValidationException::withMessages(['backup' => ['ไฟล์สำรองไม่ใช่ JSON ที่ถูกต้อง']]);
        }

        if (! is_array($decoded) || ! is_array($decoded['backup'] ?? null)) {
            throw ValidationException::withMessages(['backup' => ['ไม่พบข้อมูลสำรองในคำขอ']]);
        }

        return response()->json(['data' => ['restored' => $service->restore($decoded['backup'])]]);
    }
}