<?php

namespace App\Http\Controllers\Api;

use App\Application\Sync\SyncPullService;
use App\Application\Sync\SyncPushService;
use App\Http\Controllers\Controller;
use App\Http\Requests\SyncPushRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SyncController extends Controller
{
    /** Always 200 when the envelope is valid: each op reports applied / conflict / rejected on its own. */
    public function push(SyncPushRequest $request, SyncPushService $service): JsonResponse
    {
        $v = $request->validated();

        return response()->json(['data' => ['results' => $service->push($v['device_id'], $v['ops'])]]);
    }

    public function pull(Request $request, SyncPullService $service): JsonResponse
    {
        $v = $request->validate([
            'cursor' => ['nullable', 'integer', 'min:0'],
            'limit' => ['nullable', 'integer', 'between:1,1000'],
        ]);

        return response()->json(['data' => $service->pull((int) ($v['cursor'] ?? 0), (int) ($v['limit'] ?? 500))]);
    }
}