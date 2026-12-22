import { cells } from '../cells';

export const component: DraymanComponent = async () => {
    const grid = cells(400, 3);
    return () => <div class="growing-box" style={{ width: '400px', height: '150px' }}>
        <drayman-grid style={{ height: '100%', overflow: 'auto' }} cellHeight={30} cellWidth={120} rowCount={400} columnCount={3} grid={grid} />
    </div>;
};
