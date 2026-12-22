import '@testing-library/jest-dom';

import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import React from 'react';

import Dialog, {dialog} from './Dialog';
import {EStatus} from './types';


describe('Dialog', () => {
    it('應該能正常渲染 Dialog 組件', () => {
        render(<Dialog />);
        // 初始不顯示內容
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('呼叫 show 後應該顯示內容', () => {
        render(<Dialog />);
        act(() => {
            dialog({
                message: '測試訊息',
                status: EStatus.info,
            });
        });
        // 由於 DialogWrapper 內容複雜，僅驗證訊息是否出現
        expect(screen.getByText('測試訊息')).toBeInTheDocument();
    });


    it('呼叫 dialog.success 應顯示 success 狀態', () => {
        render(<Dialog />);
        act(() => {
            dialog.success('成功訊息');
        });
        expect(screen.getByText('成功訊息')).toBeInTheDocument();
    });
});


describe('Dialog 的關閉', () => {
    const originalAnimate = Element.prototype.animate;
    const originalMatchMedia = window.matchMedia;

    afterEach(() => {
        Element.prototype.animate = originalAnimate;
        window.matchMedia = originalMatchMedia;
    });

    /** 開啟一個 dialog，再按下它的按鈕 */
    const openAndClose = (message: string) => {
        render(<Dialog />);
        act(() => {
            dialog.success(message);
        });
        expect(screen.getByText(message)).toBeInTheDocument();
        fireEvent.click(screen.getAllByRole('button')[0]);
    };

    it('環境不支援 Web Animations API 時，按下按鈕後會關閉', async () => {
        // jsdom 沒有 Element.prototype.animate
        expect(Element.prototype.animate).toBeUndefined();

        openAndClose('不支援動畫');

        await waitFor(() => expect(screen.queryByText('不支援動畫')).toBeNull());
    });

    it('使用者開啟「減少動態效果」時不播放動畫，按下按鈕後會關閉', async () => {
        const animate = jest.fn();
        Element.prototype.animate = animate;
        window.matchMedia = jest.fn((query: string) => ({
            matches: query === '(prefers-reduced-motion: reduce)',
        })) as unknown as typeof window.matchMedia;

        openAndClose('減少動態效果');

        await waitFor(() => expect(screen.queryByText('減少動態效果')).toBeNull());
        expect(animate).not.toHaveBeenCalled();
    });
});
