import { bars } from '../sales';

export const component: DraymanComponent = async ({ forceUpdate }) => {
    const log = [];
    const note = (what: string) => async (x: any) => { log.push(what + ' ' + JSON.stringify(x)); await forceUpdate(); };
    return () => <div>
        <div class="slices" style={{ width: '420px', height: '240px' }}>
            <drayman-ngx-charts type="pie" legend results={bars} onSelect={note('select')} onDblClick={note('double')} />
        </div>
        <pre class="log">{log.join('\n')}</pre>
    </div>;
};
