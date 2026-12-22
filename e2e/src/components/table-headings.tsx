const long = 'A long note that says a great deal. '.repeat(20);

export const component: DraymanComponent = async () => {
    return () => <div style={{ width: '600px', height: '400px' }}>
        <drayman-table style={{ height: '100%' }} disableToolbar
            columns={[
                { field: 'note', label: 'Note' },
                { field: 'amount', label: 'Amount', style: { textAlign: 'right', width: '150px' } },
                { field: 'total', label: 'Total', style: { 'text-align': 'right', width: '150px' } },
            ]}
            data={[{ note: { type: 'text', value: long, lines: 2 }, amount: { type: 'text', value: '100' }, total: { type: 'text', value: '200' } }]} />
    </div>;
};
