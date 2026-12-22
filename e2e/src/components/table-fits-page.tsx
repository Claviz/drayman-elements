import { columns, rows } from '../orders';

export const component: DraymanComponent = async ({ forceUpdate }) => {
    let count = 40;
    return () => <div>
        <drayman-button label="Keep six rows" onClick={async () => { count = 6; await forceUpdate(); }} />
        <div style={{ height: '700px' }}>
            <drayman-table style={{ height: '100%' }} disableToolbar pagination fitPageSize columns={columns} data={rows(40).slice(0, count)} />
        </div>
    </div>;
};
