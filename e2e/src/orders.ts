// Rows of a name and an amount; the amount is text, as values from a database often are.
export const rows = (count: number) => Array.from({ length: count }, (_, i) => ({
    name: { type: 'text' as const, value: 'Row ' + i },
    amount: { type: 'text' as const, value: String(i * 100), style: { textAlign: 'right' as const } },
}));

export const columns = [{ field: 'name', label: 'Name' }, { field: 'amount', label: 'Amount', style: { textAlign: 'right' as const } }];
