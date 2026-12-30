export type IdleExitActivity = { enter: () => void; leave: () => void };

type TimerApi = {
    setTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
    clearTimeout: (id: ReturnType<typeof setTimeout>) => void;
};

/**
 * 网页全部关闭且后台无进行中模型任务时，等待宽限期后触发优雅退出。
 * 仅在至少建立过一次网页连接后生效，避免浏览器启动较慢或无头模式误退出。
 */
export class IdleExitMonitor {
    private clients = 0;
    private tasks = 0;
    private seenClient = false;
    private triggered = false;
    private disposed = false;
    private timer: ReturnType<typeof setTimeout> | undefined;

    constructor(
        private readonly graceMs: number,
        private readonly onExit: () => void,
        private readonly timers: TimerApi = { setTimeout, clearTimeout },
    ) {
        if (!Number.isFinite(graceMs) || graceMs < 0) throw new RangeError("INVALID_IDLE_EXIT");
    }

    enterClient() {
        if (this.disposed || this.triggered) return;
        this.seenClient = true;
        this.clients += 1;
        this.cancelTimer();
    }

    leaveClient() {
        if (this.disposed || this.triggered) return;
        this.clients = Math.max(0, this.clients - 1);
        this.maybeSchedule();
    }

    enterTask() {
        if (this.disposed || this.triggered) return;
        this.tasks += 1;
        this.cancelTimer();
    }

    leaveTask() {
        if (this.disposed || this.triggered) return;
        this.tasks = Math.max(0, this.tasks - 1);
        this.maybeSchedule();
    }

    dispose() {
        this.disposed = true;
        this.cancelTimer();
    }

    private cancelTimer() {
        if (this.timer === undefined) return;
        this.timers.clearTimeout(this.timer);
        this.timer = undefined;
    }

    private maybeSchedule() {
        if (this.disposed || this.triggered || !this.seenClient || this.clients > 0 || this.tasks > 0 || this.timer !== undefined) return;
        this.timer = this.timers.setTimeout(() => {
            this.timer = undefined;
            if (this.disposed || this.triggered || this.clients > 0 || this.tasks > 0) return;
            this.triggered = true;
            this.onExit();
        }, this.graceMs);
    }
}
