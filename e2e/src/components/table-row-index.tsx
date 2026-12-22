import { rows } from '../orders';

export const component: DraymanComponent = async ({ forceUpdate }) => {
    const data = rows(12).map(row => ({ ...row, act: { type: 'button' as const, value: 'Open' } }));
    let clicked = 'none';
    let opened = 'none';
    return () => <div style={{ height: '600px' }}>
        <div>Clicked: {clicked}</div>
        <div>Opened: {opened}</div>
        <drayman-table style={{ height: '100%' }} search pagination data={data}
            columns={[{ field: 'name', label: 'Name' }, { field: 'act', label: '' }]}
            onCellClick={async ({ rowIndex }) => { clicked = data[rowIndex]?.name.value ?? 'no row'; await forceUpdate(); }}
            onCellButtonClick={async ({ rowIndex }) => { opened = data[rowIndex]?.name.value ?? 'no row'; await forceUpdate(); }} />
    </div>;
};
