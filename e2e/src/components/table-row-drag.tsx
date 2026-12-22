import { columns, rows } from '../orders';

export const component: DraymanComponent = async ({ forceUpdate }) => {
    const data = rows(3);
    let clicked = 'none';
    return () => <div style={{ height: '400px' }}>
        <div>Clicked: {clicked}</div>
        <drayman-table style={{ height: '100%' }} disableToolbar rowDrag columns={columns} data={data}
            onCellClick={async ({ rowIndex, row }) => { clicked = (data[rowIndex]?.name.value ?? 'no row') + ' as ' + row.name.value; await forceUpdate(); }} />
    </div>;
};
