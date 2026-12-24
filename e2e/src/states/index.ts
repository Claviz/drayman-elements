import { charts } from './charts';
import { graph } from './graph';

// The options an element is shown with, by a name for each set. An open element is changed from each to every other
// (tests/changed-while-open.spec.ts), so each type, option and kind of data is in one of them.
// The sets are in groups, by a name for each group; those of one group follow each other.
export const states: Record<string, Record<string, Record<string, any>>> = {
    'drayman-ngx-charts': charts,
    'drayman-ngx-graph': graph,
};
