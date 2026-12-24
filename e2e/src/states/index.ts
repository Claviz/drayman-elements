import { charts } from './charts';
import { graph } from './graph';

// The options an element is shown with, by a name for each set. An open element is changed from each to every other
// (tests/changed-while-open.spec.ts), so each type, option and kind of data is in one of them.
// The sets are in groups, by a name for each group; those of one group follow each other.
export const states: Record<string, Record<string, Record<string, any>>> = {
    'drayman-ngx-charts': charts,
    'drayman-ngx-graph': graph,
};

// The sets an element can be changed between in any order, with some options of one and some of another. Not a graph's
// views: turned off, their options leave the view where it was, so what is shown rightly depends on what came before.
export const anyOrder = (element: string): Record<string, any>[] => {
    const { views, ...groups } = states[element];
    return Object.values(groups).flatMap(all => Object.values(all));
};
