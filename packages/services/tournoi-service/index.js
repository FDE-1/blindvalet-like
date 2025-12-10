const DistributedLock = require('../clock-service');

class Tournoi {
    constructor(name, state = 'not started', timer = 0, bbSbList = []) {
        this.name = name;  
        this.state = state;
        this.timer = timer;
        this.bbSbList = bbSbList;
    }

    async startTournament(userId) {
        if (this.state === 'not started') {
            const Lock = await DistributedLock.aqcuireLock(this.name, userId);
            while(!Lock){
                Lock = DistributedLock.aqcuireLock(this.name, userId);
            }
            this.state = 'live';
            console.log(`Tournament "${this.name}" started.`);
            this.startTimer();
        } else {
            console.log(`Tournament "${this.name}" is already ${this.state}.`);
        }
    }

    async pauseTournament() {
        for (let i = 0; i < 5; i++) {
            await DistributedLock.aqcuireLock(this.name, userId);
        }
        if (this.state === 'live') {
            this.state = 'paused';
            console.log(`Tournament "${this.name}" paused.`);
        } else {
        console.log(`Tournament "${this.name}" can't be paused as it's ${this.state}.`);
        }
    }

    async endTournament() {
        if (this.state !== 'ended') {
        this.state = 'ended';
        console.log(`Tournament "${this.name}" ended.`);
        } else {
        console.log(`Tournament "${this.name}" is already ended.`);
        }
    }

    async addBlindLevel(bb, sb) {
        this.bbSbList.push((bb, sb));
        console.log(`Added blind level: BB=${bb}, SB=${sb}`);
    }

    async getBlindLevels() {
        return this.bbSbList;
    }

    async startTimer() {
        this.timer = 0;
        const interval = setInterval(() => {
        if (this.state === 'live') {
            this.timer++;
            console.log(`Tournament "${this.name}" timer: ${this.timer} seconds.`);
        } else {
            clearInterval(interval);
        }
        }, 1000);
    }

    async getState() {
        return this.state;
    }

    async getTimer() {
        return this.timer;
    }

}
module.exports = Tournoi;