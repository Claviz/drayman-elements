import { columns, rows } from '../orders';

export const component: DraymanComponent = async () => {
    return () => <div>
        <div class="plain" style={{ height: '200px' }}>
            <drayman-table style={{ height: '100%' }} disableToolbar columns={columns} data={rows(2)} />
        </div>
        <div class="clickable" style={{ height: '200px' }}>
            <drayman-table style={{ height: '100%' }} disableToolbar columns={columns} data={rows(2)}
                clickableRows={[true, false]} onCellClick={async () => { }} />
        </div>
        <div class="handles" style={{ height: '200px' }}>
            <drayman-table style={{ height: '100%' }} disableToolbar columns={columns} data={rows(2)}
                select rowDrag onCellClick={async () => { }} />
        </div>
    </div>;
};
