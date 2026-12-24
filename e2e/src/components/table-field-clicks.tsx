const row = {
    name: { type: 'text' as const, value: 'Row 0' },
    act: { type: 'button' as const, value: 'Open' },
    off: { type: 'button' as const, value: 'Closed', disabled: true },
    paid: { type: 'checkbox' as const, value: false },
    note: { type: 'text-field' as const, value: 'Note' },
    amount: { type: 'number-field' as const, value: 5 },
    size: { type: 'select' as const, value: 's', options: [{ value: 's', label: 'Small' }, { value: 'l', label: 'Large' }] },
    day: { type: 'datepicker' as const, value: '2026-01-15' },
    time: { type: 'timepicker' as const, value: '10:30' },
    file: { type: 'file-uploader' as const, value: '' },
};
const columns = Object.keys(row).map(field => ({ field, label: field }));

export const component: DraymanComponent = async ({ forceUpdate }) => {
    const said: string[] = [];
    const say = async ({ field }: { field: string }) => {
        said.push(field);
        await forceUpdate();
    };
    return () => <div style={{ height: '350px' }}>
        {/* Where a date field opens its calendar: Claviz's page has it. */}
        <div class="drayman-elements-container"></div>
        {/* A height of its own: a table that moves while a field is pressed gets the click instead of the field. */}
        <div class="said" style={{ height: '20px' }}>{said.join(', ')}</div>
        <drayman-table disableToolbar columns={columns} data={[row]} onCellClick={say} onCellValueChange={say} />
    </div>;
};
