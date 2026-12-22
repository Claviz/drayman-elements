import { cells } from '../cells';

// Like a pivot grid on a tab not shown yet: the component sends only the rows the grid says it shows.
// rowsChangeWhenShown: the render that shows the grid also gives it a new rowCount, as when its data comes with the tab.
export const component: DraymanComponent<{ rowsChangeWhenShown?: string }> = async ({ props, forceUpdate }) => {
    let shown = false;
    let rowsInView = 0;
    const tell = async ({ visibleRowCount }) => { rowsInView = visibleRowCount; await forceUpdate(); };
    return () => <div>
        <drayman-button label="Show the grid" onClick={async () => { shown = true; await forceUpdate(); }} />
        <div style={{ display: shown ? 'block' : 'none', width: '400px', height: '300px' }}>
            <drayman-grid style={{ height: '100%', overflow: 'auto' }} cellHeight={30} cellWidth={120} rowCount={props.rowsChangeWhenShown && !shown ? 399 : 400}
                columnCount={3} grid={cells(rowsInView, 3)} onLoad={tell} onScroll={tell} />
        </div>
    </div>;
};
