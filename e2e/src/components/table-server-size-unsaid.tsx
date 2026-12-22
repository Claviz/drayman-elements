import { columns, rows } from '../orders';

export const component: DraymanComponent = async ({ forceUpdate }) => {
    const all = rows(40);
    let pageIndex = 0, size = 5;
    return () => <div style={{ height: '700px' }}>
        <drayman-table style={{ height: '100%' }} disableToolbar pagination fitPageSize disableInternalProcessing
            columns={columns} data={all.slice(pageIndex * size, (pageIndex + 1) * size)} itemCount={all.length} pageIndex={pageIndex}
            onPageChange={async (change) => { pageIndex = change.pageIndex; size = change.pageSize; await forceUpdate(); }} />
    </div>;
};
