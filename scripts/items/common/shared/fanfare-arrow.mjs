import {ask, promptSession} from "../../../prompts.mjs";

let announced = new WeakSet();

export async function prepareFanfare(roll, workflow, ammo) {
    let response = await ask(promptSession(workflow.actor), {
        title: ammo.name, content: "Describe the sound and its volume.",
        inputs: [["text", [{name: "sound", label: "Sound on impact"}]]], buttons: "okCancel"
    });
    if (!response?.buttons) return false;
    roll.options.mmmFanfareSound = String(response.sound ?? "").trim();
}

export async function announceFanfare(workflow, ammo) {
    if (workflow.aborted || workflow.ammunition?.uuid !== ammo.uuid || announced.has(workflow) ||
        !(workflow.hitTargets?.size || workflow.hitTargetsEC?.size)) return;
    announced.add(workflow);
    await ChatMessage.create({speaker: ChatMessage.getSpeaker({actor: workflow.actor}),
        content: "Fanfare ammunition hits without injury. " +
            foundry.utils.escapeHTML(workflow.attackRoll.options.mmmFanfareSound || "A sound of the archer's choice erupts.") +
            " Listeners can identify the illusion with DC 10 Investigation."});
}

export function registerFanfare(registerPostAttackWrapper) {
    registerPostAttackWrapper("fanfare", function (wrapped, ...args) {
        return this.ammunition?.flags?.["motos-meticulous-machinations"]?.common?.ammo === "fanfare" && !this.aborted
            ? this.WorkflowState_RollFinished : wrapped(...args);
    });
}
