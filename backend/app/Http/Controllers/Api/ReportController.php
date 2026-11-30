<?php

namespace App\Http\Controllers\Api;

use App\Application\Reports\ReportExporter;
use App\Application\Reports\ReportRange;
use App\Application\Reports\ReportService;
use App\Application\Reports\ReportTables;
use App\Http\Controllers\Controller;
use App\Support\Day;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class ReportController extends Controller
{
    public function show(Request $request, ReportService $service): JsonResponse
    {
        $v = $request->validate(['from' => ['required', 'string'], 'to' => ['required', 'string']]);

        return response()->json(['data' => $service->build(ReportRange::make($v['from'], $v['to']), Day::today())]);
    }

    public function export(Request $request, ReportService $service, ReportExporter $exporter): Response
    {
        $v = $request->validate([
            'from' => ['required', 'string'],
            'to' => ['required', 'string'],
            'format' => ['required', Rule::in(['csv', 'xlsx'])],
            'section' => ['nullable', Rule::in(ReportTables::keys())],
        ]);

        $range = ReportRange::make($v['from'], $v['to']);
        $tables = ReportTables::build($service->build($range, Day::today()));
        $base = "finance-report_{$range->from}_{$range->to}";

        if ($v['format'] === 'xlsx') {
            return $exporter->xlsx($tables, "{$base}.xlsx");
        }

        $section = $v['section'] ?? null;
        if ($section === null) {
            throw ValidationException::withMessages(['section' => ['ต้องระบุรายงานที่ต้องการส่งออก']]);
        }

        return response($exporter->csv($tables[$section]), 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$base}_{$section}.csv\"",
        ]);
    }
}