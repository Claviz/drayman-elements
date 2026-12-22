import { columns, rows } from '../orders';

export const component: DraymanComponent = async ({ forceUpdate }) => {
    const all = rows(40);
    let pageIndex = 0, pageSize = 5, slow = false;
    const asked = [];
    return () => <div>
        <div class="asked">Asked: {asked.join(', ') || 'none'}</div>
        <drayman-button label="Answer the next one slowly" onClick={async () => { slow = true; await forceUpdate(); }} />
        <div class="box" style={{ height: '700px' }}>
            <drayman-table style={{ height: '100%' }} disableToolbar pagination fitPageSize disableInternalProcessing
                columns={columns} data={all.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize)}
                itemCount={all.length} pageIndex={pageIndex} pageSize={pageSize}
                onPageChange={async (change) => {
                    const late = slow;
                    slow = false;
                    asked.push(change.pageSize);
                    await forceUpdate();
                    // A slow database read.
                    if (late) await new Promise(done => setTimeout(done, 1500));
                    pageIndex = change.pageIndex;
                    pageSize = change.pageSize;
                    await forceUpdate();
                }} />
        </div>
    </div>;
};
