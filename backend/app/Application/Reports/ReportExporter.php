<?php

declare(strict_types=1);

namespace App\Application\Reports;

use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class ReportExporter
{
    /** Text that a spreadsheet would run as a formula is made harmless (money cells are never touched). */
    public static function safeText(mixed $value): string
    {
        $text = (string) $value;

        return $text !== '' && strpbrk($text[0], "=+-@\t\r") !== false ? "'" . $text : $text;
    }

    /** @param array{title: string, columns: list<array{0: string, 1: string}>, rows: list<list<mixed>>} $table */
    public function csv(array $table): string
    {
        $stream = fopen('php://temp', 'r+');
        fwrite($stream, "\xEF\xBB\xBF"); // UTF-8 BOM so Excel reads Thai correctly
        fputcsv($stream, array_map(static fn (array $c): string => $c[0], $table['columns']), ',', '"', '');

        foreach ($table['rows'] as $row) {
            $cells = [];
            foreach ($row as $i => $value) {
                $type = $table['columns'][$i][1] ?? 'text';
                $cells[] = $type === 'text' ? self::safeText($value) : (string) $value;
            }
            fputcsv($stream, $cells, ',', '"', '');
        }

        rewind($stream);
        $content = (string) stream_get_contents($stream);
        fclose($stream);

        return $content;
    }

    /**
     * One sheet per table. Money is written as a number cell for display (#,##0.00): the values
     * are already final strings from the server, nothing is calculated here.
     *
     * @param array<string, array{title: string, columns: list<array{0: string, 1: string}>, rows: list<list<mixed>>}> $tables
     */
    public function xlsx(array $tables, string $filename): StreamedResponse
    {
        $book = new Spreadsheet();
        $first = true;

        foreach ($tables as $table) {
            $sheet = $first ? $book->getActiveSheet() : $book->createSheet();
            $first = false;
            $sheet->setTitle(mb_substr($table['title'], 0, 31));

            foreach ($table['columns'] as $c => $column) {
                $sheet->setCellValueExplicit([$c + 1, 1], $column[0], DataType::TYPE_STRING);
                $sheet->getStyle([$c + 1, 1])->getFont()->setBold(true);
                $sheet->getColumnDimensionByColumn($c + 1)->setAutoSize(true);
            }

            foreach ($table['rows'] as $r => $row) {
                foreach ($row as $c => $value) {
                    $type = $table['columns'][$c][1] ?? 'text';
                    $position = [$c + 1, $r + 2];
                    if ($type === 'text' || $value === '' || $value === null) {
                        $sheet->setCellValueExplicit($position, self::safeText($value), DataType::TYPE_STRING);
                    } else {
                        $sheet->setCellValueExplicit($position, (string) $value, DataType::TYPE_NUMERIC);
                        if ($type === 'money') {
                            $sheet->getStyle($position)->getNumberFormat()->setFormatCode('#,##0.00');
                        }
                    }
                }
            }
        }

        $book->setActiveSheetIndex(0);

        return response()->streamDownload(
            static function () use ($book): void {
                (new Xlsx($book))->save('php://output');
            },
            $filename,
            ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
        );
    }
}