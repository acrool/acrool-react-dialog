import {act, render, screen} from '@testing-library/react';
import React from 'react';

import DialogPortal, {dialog} from '../Dialog';
import {IModalOptions} from '../types';


interface IPlayed {
    el: Element
    timing: {duration: number, delay: number, easing: string}
    finish: () => void
}

/** 播放過的動畫，依先後順序 */
let played: IPlayed[] = [];


/**
 * 測試環境 (jsdom) 沒有 Web Animations API：補一個只記錄、由測試決定何時播完的
 */
function fakeAnimate(this: Element, _keyframes: unknown, timing: IPlayed['timing']) {
    let finish = () => {};
    const finished = new Promise<void>(resolve => {
        finish = resolve;
    });
    const animation = {
        finished, playState: 'running', currentTime: 0, startTime: 0, playbackRate: 1, onfinish: null as null | (() => void),
        effect: {getComputedTiming: () => timing, updateTiming: () => undefined},
        play: () => undefined, pause: () => undefined, cancel: () => undefined, commitStyles: () => undefined,
        finish: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined,
    };
    played.push({
        el: this, timing, finish: () => {
            animation.playState = 'finished';
            animation.onfinish?.();
            finish();
        },
    });
    return animation;
}


/**
 * 等 effect 與排定的工作都跑完
 */
const flush = async () => {
    await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 20));
    });
};


const isMask = (el: Element) => el.matches('.motionMaskWrapper');

/**
 * 遮罩播過的動畫的時間與曲線
 */
const getMaskTimings = () => played
    .filter(item => isMask(item.el))
    .map(({timing}) => ({duration: timing.duration, delay: timing.delay, easing: timing.easing}));


/**
 * 開啟再關閉一個提示視窗
 * @param modalOptions
 */
const openAndClose = async (modalOptions?: IModalOptions) => {
    render(<DialogPortal modalOptions={modalOptions}/>);
    act(() => dialog({message: 'sample', buttons: [{children: 'ok'}]}));
    await flush();
    act(() => screen.getByRole('button', {name: 'ok'}).click());
    await flush();
};


describe('遮罩的動畫設定', () => {
    beforeEach(() => {
        played = [];
        Object.defineProperty(Element.prototype, 'animate', {configurable: true, writable: true, value: fakeAnimate});
    });

    afterEach(() => {
        delete (Element.prototype as Partial<Element>).animate;
    });

    it('沒有設定時，淡入 0.3 秒、淡出 0.18 秒，都不延遲', async () => {
        await openAndClose();
        expect(getMaskTimings().map(({duration, delay}) => [duration, delay])).toEqual([[300, 0], [180, 0]]);
    });

    it('淡入、淡出可以各自設定時間、延遲與曲線', async () => {
        await openAndClose({maskAnimation: {enter: {duration: .2}, exit: {duration: .2, delay: .05, ease: [.3, 0, .4, 1]}}});
        const [enter, exit] = getMaskTimings();
        expect([enter.duration, enter.delay]).toEqual([200, 0]);
        expect(exit).toEqual({duration: 200, delay: 50, easing: 'cubic-bezier(0.3, 0, 0.4, 1)'});
    });

    it('只設定延遲時，時間與曲線維持預設', async () => {
        await openAndClose({maskAnimation: {exit: {delay: .05}}});
        expect(getMaskTimings()[1]).toEqual({duration: 180, delay: 50, easing: 'ease-out'});
    });

    it('遮罩比內容晚播完時，等遮罩播完才移除', async () => {
        await openAndClose({maskAnimation: {exit: {delay: .05}}});

        await act(async () => played.filter(item => !isMask(item.el)).forEach(item => item.finish()));
        await flush();
        expect(screen.queryByText('sample')).not.toBeNull();

        await act(async () => played.forEach(item => item.finish()));
        await flush();
        expect(screen.queryByText('sample')).toBeNull();
    });
});
