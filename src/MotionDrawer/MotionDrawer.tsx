import {clsx} from 'clsx';
import {usePresence} from 'motion/react';
import {useAnimate} from 'motion/react-mini';
import {ReactNode, useEffect, useLayoutEffect, useRef} from 'react';

import {IModalMotion, IModalOptions} from '../types';
import styles from './motion-drawer.module.scss';


/**
 * 在 client 用 useLayoutEffect，SSR 退回 useEffect 以免警告。
 * 動畫必須在瀏覽器繪製之前啟動：用 useEffect 的話，彈窗會先以最終樣子畫出一格，
 * 下一格才跳回起點開始進場，看起來會閃一下。
 */
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;


/**
 * 預設動畫
 * 遮罩: 先暗下來，內容再進來；關閉時晚一點才變亮，內容快不見了背景才亮
 *       (兩個一起慢慢淡出的話，背景已經亮了、內容還淡淡地留著，看起來像殘影)
 * 內容: 在原地淡入、略為放大，一路減速、不回彈；淡入走在前面，看得清楚的時候還在動。
 *       關閉時略為縮小、很快淡掉，比進場短、不減速
 */
const defaultMaskMotion: Required<IModalMotion> = {
    enter: {keyframes: {opacity: [0, 1]}, options: {duration: .2, ease: 'easeOut'}},
    exit: {keyframes: {opacity: 0}, options: {duration: .2, delay: .05, ease: [.3, 0, .4, 1]}},
};

const defaultContentMotion: Required<IModalMotion> = {
    enter: {
        keyframes: {opacity: [0, 1], transform: ['scale(.95)', 'scale(1)']},
        options: {duration: .4, ease: [.2, .6, .2, 1], opacity: {duration: .12, ease: 'easeOut'}},
    },
    exit: {
        keyframes: {opacity: 0, transform: 'scale(.97)'},
        options: {duration: .2, ease: [.3, .2, .7, .8], opacity: {duration: .12, ease: 'linear'}},
    },
};

interface IProps {
    modalOptions?: IModalOptions
    children: ReactNode
}


/**
 * 是否不播放動畫
 * - 環境不支援 Web Animations API (例如測試環境)
 * - 使用者開啟「減少動態效果」
 */
const checkIsSkipMotion = (el: Element|null): boolean => {
    if(!el || typeof el.animate !== 'function') return true;
    return typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};


/**
 * 開啟動畫抽屜
 *
 * 離場後才移除節點由 AnimatePresence + usePresence 處理 (需放在 AnimatePresence 內)，
 * 動畫由 motion mini (Web Animations API) 播放
 *
 * @param children
 * @param modalOptions
 */
const MotionDrawer = ({
    children,
    modalOptions,
}: IProps) => {
    const [isPresent, safeToRemove] = usePresence();
    const [scope, animate] = useAnimate<HTMLDivElement>();
    const maskRef = useRef<HTMLDivElement>(null);
    const contentRef = useRef<HTMLDivElement>(null);

    // 離場動畫結束時用來確認「是否仍在離場」：離場途中又進場的話，舊的離場不可以把節點移除
    const isPresentRef = useRef(isPresent);
    isPresentRef.current = isPresent;

    useIsomorphicLayoutEffect(() => {
        const maskEl = maskRef.current;
        const contentEl = contentRef.current;
        const step = isPresent ? 'enter': 'exit';
        const contentMotion = modalOptions?.motion?.[step] ?? defaultContentMotion[step];
        const maskMotion = defaultMaskMotion[step];
        const maskOptions = {...maskMotion.options, ...modalOptions?.maskAnimation?.[step]};

        if(checkIsSkipMotion(contentEl) || !maskEl || !contentEl){
            // 子層的 layout effect 比 AnimatePresence 登記離場更早執行，同步呼叫 safeToRemove 會被忽略、
            // 節點永遠留著，所以延後一個 microtask
            if(!isPresent){
                queueMicrotask(() => {
                    if(!isPresentRef.current) safeToRemove?.();
                });
            }
            return;
        }

        const animations = [
            animate(maskEl, maskMotion.keyframes, maskOptions),
            animate(contentEl, contentMotion.keyframes, contentMotion.options),
        ];

        if(!isPresent){
            // 離場動畫播完才讓 AnimatePresence 移除節點；動畫被中斷時也要移除，避免節點殘留
            Promise.all(animations)
                .catch(() => undefined)
                .then(() => {
                    if(!isPresentRef.current) safeToRemove?.();
                });
        }
    }, [isPresent]);

    return <div
        ref={scope}
        className={styles.motionDrawer}
        data-exiting={isPresent ? undefined: ''}
    >
        <div ref={maskRef} className={styles.motionMaskWrapper}/>
        <div
            ref={contentRef}
            className={clsx(styles.motionAnimationWrapper, modalOptions?.className)}
        >
            {children}
        </div>
    </div>;
};


export default MotionDrawer;
