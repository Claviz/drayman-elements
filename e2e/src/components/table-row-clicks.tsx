import { columns, rows } from '../orders';

export const component: DraymanComponent = async ({ forceUpdate }) => {
    const clicked = [];
    return () => <div style={{ height: '400px' }}>
        <div>Clicked: {clicked.join(', ') || 'none'}</div>
        <drayman-table style={{ height: '100%' }} disableToolbar columns={columns} data={rows(3)}
            onCellClick={async ({ rowIndex }) => { clicked.push(rowIndex); await forceUpdate(); }} />
    </div>;
};
