# Font Swap 字型標記替換

雲端 Figma MCP 載不到某些字型（例如 PingFang TC）時，先用替代字型排版，並在圖層名稱留下標記。之後在本機 Figma 執行這個 plugin，一次換回正確的文字樣式或字型。

## 安裝（只需一次）
1. 打開 Figma 桌面版
2. 選單 **Plugins → Development → Import plugin from manifest…**
3. 選這個資料夾裡的 `manifest.json`

## 使用
1. 打開設計檔，切到要處理的頁面
2. （可選）先選取要處理的範圍，沒選就處理整個頁面
3. **Plugins → Development → Font Swap 字型標記替換**
4. 全部成功會自動關閉；有失敗的會跳出清單，點名稱可以跳到該圖層

## 標記格式（寫在文字圖層名稱裡）
| 標記 | 作用 | 範例 |
|---|---|---|
| `⟦ts:樣式名稱\|樣式key⟧` | 套用 Library 文字樣式 | `⟦ts:14pt/regular\|4f11f1f6…⟧` |
| `⟦font:家族/字重⟧` | 只換字型 | `⟦font:PingFang TC/Medium⟧` |

成功後標記會從圖層名稱移除。

## 常見失敗原因
- **這台電腦沒有該字型**：先安裝字型再執行
- **無法匯入樣式**：這個檔案沒有啟用或沒有權限使用該 Library
- 一個文字框只能套一種樣式；混用字級的文字（例如「$」比數字小）要拆成兩個圖層
