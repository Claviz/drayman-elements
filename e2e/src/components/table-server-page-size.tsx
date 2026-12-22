import { columns, rows } from '../orders';

export const component: DraymanComponent = async ({ forceUpdate }) => {
    const all = rows(40);
    let pageIndex = 0, pageSize = 5;
    const asked = [];
    return () => <div>
        <div class="asked">Asked: {asked.join(', ') || 'none'}</div>
        <div style={{ height: '700px' }}>
            <drayman-table style={{ height: '100%' }} disableToolbar pagination fitPageSize disableInternalProcessing
                columns={columns} data={all.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize)}
                itemCount={all.length} pageIndex={pageIndex} pageSize={pageSize}
                onPageChange={async (change) => {
                    asked.push(change.pageSize);
                    // The server sends at most 8 rows a page.
                    pageIndex = change.pageIndex;
                    pageSize = Math.min(change.pageSize, 8);
                    await forceUpdate();
                }} />
        </div>
    </div>;
};
