let filters = new Set();

export function registerOptionalFilter(filter) {
    if (!globalThis.libWrapper || !MidiQOL.apps?.RollModifyDialog) return;
    if (!filters.size) {
        libWrapper.register("motos-meticulous-machinations", "MidiQOL.apps.RollModifyDialog.prototype._prepareContext",
            function (wrapped, ...args) {
                for (let prepare of filters) prepare(this.data);
                return wrapped(...args);
            }, "WRAPPER");
    }
    filters.add(filter);
}
