import { columns, rows } from '../orders';

export const component: DraymanComponent = async () => {
    const pages = [];
    return () => <div style={{ height: '600px' }}>
        <drayman-table style={{ height: '100%' }} disableToolbar pagination columns={columns} data={rows(12)}
            onPageChange={async ({ pageIndex }) => { pages.push(pageIndex); }} />
    </div>;
};
