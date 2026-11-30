<?php

declare(strict_types=1);

namespace App\Application\Reports;

/**
 * The report payload as flat tables (used by CSV and Excel export).
 * Column types: text, money (decimal text), int.
 */
final class ReportTables
{
    private const STATUS = ['active' => 'กำลังผ่อน', 'completed' => 'ผ่อนครบแล้ว', 'closed_early' => 'ปิดบัญชีก่อนกำหนด'];

    /** @return list<string> */
    public static function keys(): array
    {
        return ['monthly', 'cash_flow', 'categories', 'cards', 'installments', 'debt_projection', 'savings', 'savings_monthly', 'comparison'];
    }

    /**
     * @param array<string, mixed> $r
     * @return array<string, array{title: string, columns: list<array{0: string, 1: string}>, rows: list<list<mixed>>}>
     */
    public static function build(array $r): array
    {
        $monthly = $r['monthly']['rows'];
        $totals = $r['monthly']['totals'];
        $debt = $r['debt'];

        return [
            'monthly' => self::table(
                'รายรับ-รายจ่ายรายเดือน',
                [['เดือน', 'text'], ['รายรับ', 'money'], ['รายจ่าย', 'money'], ['คงเหลือ', 'money'], ['ดอกเบี้ยผ่อน', 'money'], ['ดอกเบี้ยบัตร', 'money']],
                array_merge(
                    array_map(static fn (array $x): array => [$x['month'], $x['income'], $x['spending'], $x['net'], $x['installment_interest'], $x['card_interest']], $monthly),
                    [['รวม', $totals['income'], $totals['spending'], $totals['net'], $totals['installment_interest'], $totals['card_interest']]],
                ),
            ),
            'cash_flow' => self::table(
                'กระแสเงินสดรายเดือน',
                [['เดือน', 'text'], ['เงินเข้า', 'money'], ['รายจ่ายเงินสด', 'money'], ['ชำระบัตร', 'money'], ['ชำระผ่อน', 'money'], ['เงินออกรวม', 'money'], ['สุทธิ', 'money']],
                array_merge(
                    array_map(static fn (array $x): array => [$x['month'], $x['income'], $x['cash_expense'], $x['card_payments'], $x['installment_payments'], $x['cash_out'], $x['cash_net']], $monthly),
                    [['รวม', $totals['income'], $totals['cash_expense'], $totals['card_payments'], $totals['installment_payments'], $totals['cash_out'], $totals['cash_net']]],
                ),
            ),
            'categories' => self::table(
                'ค่าใช้จ่ายตามหมวดหมู่',
                [['หมวดหมู่', 'text'], ['ยอดรวม', 'money'], ['สัดส่วน (%)', 'money']],
                array_map(static fn (array $x): array => [$x['name'], $x['amount'], $x['percent'] ?? ''], $r['categories']['items']),
            ),
            'cards' => self::table(
                'หนี้บัตรเครดิต',
                [['บัตร', 'text'], ['ธนาคาร', 'text'], ['วงเงิน', 'money'], ['ยอดค้าง', 'money'], ['ใช้วงเงิน (%)', 'money']],
                array_map(static fn (array $x): array => [$x['name'], $x['bank'], $x['credit_limit'], $x['total_owed'], $x['utilization_percent'] ?? ''], $debt['cards']),
            ),
            'installments' => self::table(
                'ภาระผ่อนชำระ',
                [['แผน', 'text'], ['สถานะ', 'text'], ['งวดคงเหลือ', 'int'], ['เงินต้นคงเหลือ', 'money'], ['ดอกเบี้ยคงเหลือ', 'money'], ['ค่าธรรมเนียมคงเหลือ', 'money'], ['ดอกเบี้ยที่จ่ายแล้ว', 'money']],
                array_map(static fn (array $x): array => [$x['name'], self::STATUS[$x['status']] ?? $x['status'], $x['remaining_installments'], $x['remaining_principal'], $x['remaining_interest'], $x['remaining_fees'], $x['interest_paid']], $debt['installments']['plans']),
            ),
            'debt_projection' => self::table(
                'ยอดหนี้ผ่อนคงเหลือล่วงหน้า',
                [['เดือน', 'text'], ['เงินต้นคงเหลือปลายเดือน', 'money']],
                array_map(static fn (array $x): array => [$x['month'], $x['remaining_principal']], $debt['projection']),
            ),
            'savings' => self::table(
                'เป้าหมายออม',
                [['เป้าหมาย', 'text'], ['เป้าหมาย (บาท)', 'money'], ['ออมแล้ว', 'money'], ['ความสำเร็จ (%)', 'money']],
                array_map(static fn (array $x): array => [$x['name'], $x['target_amount'], $x['saved_amount'], $x['percent']], $r['savings']['goals']),
            ),
            'savings_monthly' => self::table(
                'เงินออมรายเดือน',
                [['เดือน', 'text'], ['ออมเพิ่ม', 'money'], ['ยอดสะสม', 'money']],
                array_map(static fn (array $x): array => [$x['month'], $x['added'], $x['cumulative']], $r['savings']['monthly']),
            ),
            'comparison' => self::table(
                'เปรียบเทียบกับช่วงก่อนหน้า',
                [['รายการ', 'text'], ["ช่วง {$r['range']['from']} ถึง {$r['range']['to']}", 'money'], ["ช่วง {$r['range']['previous_from']} ถึง {$r['range']['previous_to']}", 'money'], ['ผลต่าง', 'money']],
                array_map(
                    static fn (string $k, string $label): array => [$label, $r['comparison']['current'][$k], $r['comparison']['previous'][$k], $r['comparison']['delta'][$k]],
                    ['income', 'spending', 'net'],
                    ['รายรับ', 'รายจ่าย', 'คงเหลือสุทธิ'],
                ),
            ),
        ];
    }

    /**
     * @param list<array{0: string, 1: string}> $columns
     * @param list<list<mixed>> $rows
     * @return array{title: string, columns: list<array{0: string, 1: string}>, rows: list<list<mixed>>}
     */
    private static function table(string $title, array $columns, array $rows): array
    {
        return ['title' => $title, 'columns' => $columns, 'rows' => $rows];
    }
}