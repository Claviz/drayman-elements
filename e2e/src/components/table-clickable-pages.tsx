import { columns, rows } from '../orders';

export const component: DraymanComponent = async () => {
    return () => <div style={{ height: '600px' }}>
        <drayman-table style={{ height: '100%' }} disableToolbar pagination sort columns={columns} data={rows(12)}
            clickableRows={Array.from({ length: 12 }, (_, i) => i !== 11)} onCellClick={async () => { }} />
    </div>;
};
