import { bars } from '../sales';

export const component: DraymanComponent = async ({ forceUpdate }) => {
    let changed = false;
    // 0: open, 1: closed and dark since, 2: open again.
    let tab = 0;
    return () => <div>
        <button onClick={async () => { changed = true; await forceUpdate(); }}>Change</button>
        <div class="sized">
            {/* @ts-expect-error Every Drayman element takes className, but the types don't have it yet. */}
            <drayman-ngx-charts className={changed ? 'after' : 'before'} type="verticalBar" view={[400, 200]} results={bars} />
        </div>
        <div class="padded" style={{ width: '420px' }}><drayman-ngx-charts type="verticalBar" style={{ padding: '10px' }} results={bars} /></div>
        <div class="card" style={{ width: '420px', height: '200px', ...(changed ? { background: '#193232', color: '#E7E3D9' } : { color: '#193232' }) }}>
            <drayman-ngx-charts type="verticalBar" results={bars} />
        </div>
        <div style={{ display: tab === 1 ? 'none' : 'block' }}>
            <div class="tab" style={{ width: '420px', height: '200px', color: tab ? '#E7E3D9' : '#193232' }}>
                <drayman-ngx-charts type="verticalBar" results={bars} />
            </div>
        </div>
        <div style={{ display: tab === 2 ? 'block' : 'none' }}>
            <div class="first-hidden" style={{ display: 'inline-block' }}><drayman-ngx-charts type="verticalBar" view={[400, 200]} results={bars} /></div>
        </div>
        <button onClick={async () => { tab++; await forceUpdate(); }}>Next</button>
    </div>;
};
