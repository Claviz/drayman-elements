import { bars } from '../sales';

const box = { width: '420px', height: '240px' };

export const component: DraymanComponent = async () => {
    return () => <div>
        <div class="silent" style={box}>
            <drayman-ngx-charts type="verticalBar" legend results={bars} />
        </div>
        <div class="clicked" style={box}>
            <drayman-ngx-charts type="verticalBar" legend results={bars} onSelect={async () => { }} />
        </div>
    </div>;
};
