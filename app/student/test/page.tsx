'use client';

import React, { useState, useEffect } from 'react';

interface BebrasTask {
  id: string;
  title: string;
  description: string; // HTML mətn və şəkil
  currentAnswer: string; // Düzgün cavab (JSON string və ya sadə string)
  iframeCode: string; // İnteraktiv hissənin tam HTML/JS kodu
}

// API-dən gələcək nümunə data
const mockTaskData1: BebrasTask = {
  id: 'bebras-parrots-02',
  title: 'Tutuquşular',
  description: `
    <p class="mb-3 text-gray-700 leading-relaxed">
      Ana tutuquşunun 4 balası var. Bala tutuquşularının hər birinin seçilmiş hissələri fərqli rəngdədir. 
      İstənilən iki bala tutuquşunun bədənində eyni hissələr müxtəlif rəngdədir. 
      Tutuquşuların bədənləri <strong>qırmızı, mavi, yaşıl və sarı</strong> rəngdədir.
    </p>
    
    <div class="my-4 p-4 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center gap-4 flex-wrap">
      <!-- 1-ci tutuquşu -->
      <div class="text-center">
        <div class="w-20 h-24 bg-red-500 rounded-lg flex items-center justify-center border border-black text-white text-xs font-bold">1</div>
        <span class="text-xs text-gray-500 mt-1 block">Bala 1</span>
      </div>
      <!-- 2-ci tutuquşu -->
      <div class="text-center">
        <div class="w-20 h-24 bg-yellow-400 rounded-lg flex items-center justify-center border border-black text-xs font-bold">2</div>
        <span class="text-xs text-gray-500 mt-1 block">Bala 2</span>
      </div>
      <!-- 3-cü tutuquşu -->
      <div class="text-center">
        <div class="w-20 h-24 bg-green-600 rounded-lg flex items-center justify-center border border-black text-white text-xs font-bold">3</div>
        <span class="text-xs text-gray-500 mt-1 block">Bala 3</span>
      </div>
      <!-- 4-cü (naməlum) tutuquşu -->
      <div class="text-center">
        <div class="w-20 h-24 bg-white border-2 border-dashed border-gray-400 rounded-lg flex items-center justify-center text-gray-400 text-xs font-bold">?</div>
        <span class="text-xs text-gray-500 mt-1 block">Bala 4</span>
      </div>
    </div>

    <p class="text-gray-800 font-medium">
      Sual: 3 bala tutuquşunun rənglərinə uyğun olaraq, 4-cü balanın bədəni necə olacaq? 
      Rəngləri tutuquşunun səhifədəki hissələrinə sürüşdürün (və ya klikləyin).
    </p>
  `,
  // 4 hissə üçün düzgün rəng kombinasiyası (məsələn: Baş, Qanad, Gövdə, Döş)
  currentAnswer: JSON.stringify(['green', 'red', 'blue', 'yellow']),
  iframeCode: `
    <!DOCTYPE html>
    <html lang="az">
    <head>
      <meta charset="UTF-8" />
      <style>
        * { box-sizing: border-box; user-select: none; font-family: sans-serif; }
        body {
          margin: 0;
          padding: 16px;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 32px;
          background: transparent;
        }
        /* Tutuquşu Silueti və Hissələri */
        .parrot-container {
          position: relative;
          width: 140px;
          height: 180px;
          border: 2px solid #cbd5e1;
          border-radius: 12px;
          background: #fff;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .part {
          position: absolute;
          cursor: pointer;
          border: 1px solid #333;
          transition: background-color 0.2s;
        }
        .part.drag-over {
          outline: 3px dashed #6366f1;
        }
        /* Hissələrin təxmini koordinat/forma yerləşimi (Skelet) */
        .head { top: 15px; left: 35px; width: 45px; height: 45px; border-radius: 50%; background: #e2e8f0; }
        .chest { top: 60px; left: 40px; width: 50px; height: 50px; background: #e2e8f0; }
        .body-part { top: 110px; left: 45px; width: 45px; height: 45px; background: #e2e8f0; }
        .wing { top: 70px; left: 75px; width: 45px; height: 55px; border-radius: 20px; background: #e2e8f0; }

        /* Rəng Palitrası */
        .palette {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .swatch {
          width: 48px;
          height: 48px;
          border: 2px solid #111;
          cursor: grab;
          border-radius: 6px;
          transition: transform 0.15s;
        }
        .swatch:active { cursor: grabbing; }
        .swatch.selected { transform: scale(1.15); box-shadow: 0 0 0 3px #4f46e5; }

        .red { background-color: #dc2626; }
        .green { background-color: #16a34a; }
        .blue { background: repeating-linear-gradient(45deg, #2563eb, #2563eb 6px, #1d4ed8 6px, #1d4ed8 12px); }
        .yellow { background-color: #facc15; }

        .reset-btn {
          margin-top: 12px;
          padding: 6px 12px;
          background: #f1f5f9;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          cursor: pointer;
          font-size: 12px;
          color: #334155;
        }
      </style>
    </head>
    <body>
      <!-- Tutuquşu Hissələri -->
      <div class="parrot-container">
        <div class="part head" data-part="0"></div>
        <div class="part chest" data-part="1"></div>
        <div class="part body-part" data-part="2"></div>
        <div class="part wing" data-part="3"></div>
      </div>

      <!-- Rənglər -->
      <div>
        <div class="palette">
          <div class="swatch red" draggable="true" data-color="red"></div>
          <div class="swatch green" draggable="true" data-color="green"></div>
          <div class="swatch blue" draggable="true" data-color="blue"></div>
          <div class="swatch yellow" draggable="true" data-color="yellow"></div>
        </div>
        <button class="reset-btn" onclick="resetBoard()">Sıfırla</button>
      </div>

      <script>
        const colorStyles = {
          red: '#dc2626',
          green: '#16a34a',
          blue: 'repeating-linear-gradient(45deg, #2563eb, #2563eb 6px, #1d4ed8 6px, #1d4ed8 12px)',
          yellow: '#facc15'
        };

        let boardState = [null, null, null, null];
        let selectedColor = null;

        const swatches = document.querySelectorAll('.swatch');
        const parts = document.querySelectorAll('.part');

        function notifyParent() {
          window.parent.postMessage({
            type: 'BEBRAS_ANSWER_UPDATE',
            answer: JSON.stringify(boardState)
          }, '*');
        }

        swatches.forEach(swatch => {
          swatch.addEventListener('dragstart', (e) => {
            selectedColor = swatch.dataset.color;
            e.dataTransfer.setData('text/plain', selectedColor);
          });
          swatch.addEventListener('click', () => {
            swatches.forEach(s => s.classList.remove('selected'));
            swatch.classList.add('selected');
            selectedColor = swatch.dataset.color;
          });
        });

        parts.forEach(part => {
          const idx = Number(part.dataset.part);

          part.addEventListener('dragover', (e) => { e.preventDefault(); part.classList.add('drag-over'); });
          part.addEventListener('dragleave', () => { part.classList.remove('drag-over'); });
          part.addEventListener('drop', (e) => {
            e.preventDefault();
            part.classList.remove('drag-over');
            const color = e.dataTransfer.getData('text/plain') || selectedColor;
            if (color) applyColor(idx, part, color);
          });
          part.addEventListener('click', () => {
            if (selectedColor) applyColor(idx, part, selectedColor);
          });
        });

        function applyColor(idx, element, color) {
          boardState[idx] = color;
          element.style.background = colorStyles[color];
          notifyParent();
        }

        function resetBoard() {
          boardState = [null, null, null, null];
          parts.forEach(p => p.style.background = '#e2e8f0');
          notifyParent();
        }
      </script>
    </body>
    </html>
  `,
};


const mockTaskData2: BebrasTask = {
  id: 'bebras-cards-04',
  title: 'Plitələrin dəyişdirilməsi',
  description: `
    <p class="mb-3 text-gray-700 leading-relaxed">
      Budur, 12 plitədən ibarət bir sıra və üç yeni plitə: <strong>B, B və C</strong> hərfləri.
    </p>
    <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-4 text-sm text-gray-700 space-y-2">
      <p class="font-semibold text-gray-900">Qaydalar:</p>
      <ul class="list-disc pl-5 space-y-1">
        <li>Hərfləri nəticə üçün mümkün qədər çox xal qazanacağınız şəkildə dəyişdirin.</li>
        <li>Əvəz etmək üçün B, B və C hərflərini sətirdəki istənilən hərfi örtmək üçün sürükləyin.</li>
        <li>Yanaşı düşən hər iki eyni hərf (məsələn, A-A, B-B, C-C) sizə xal qazandırır.</li>
      </ul>
    </div>
    <p class="text-gray-800 font-medium">
      <strong>Tapşırıq:</strong> Yeni plitələri əsas sıradakı uyğun yerlərə sürükləşdirərək maksimum xalı əldə edin.
    </p>
  `,
  // 12 uzunluqlu massivdə 3 yeni plitənin yerləşdirildiyi indekslər və ya son nəticə ardıcıllığı
  currentAnswer: JSON.stringify(['A', 'B', 'B', 'C', 'A', 'B', 'C', 'B', 'B', 'A', 'A', 'A']),
  iframeCode: `
    <!DOCTYPE html>
    <html lang="az">
    <head>
      <meta charset="UTF-8" />
      <style>
        * { box-sizing: border-box; user-select: none; font-family: sans-serif; }
        body {
          margin: 0;
          padding: 16px;
          background: transparent;
          display: flex;
          flex-direction: column;
          gap: 28px;
          align-items: center;
        }
        .section-title {
          font-size: 13px;
          font-weight: bold;
          color: #475569;
          align-self: flex-start;
          margin-bottom: -16px;
        }
        /* Əsas 12 Plitə Sırası */
        .board-row {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
          justify-content: center;
        }
        .card {
          width: 42px;
          height: 56px;
          background: #fdf8f0;
          border: 2px solid #b45309;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 22px;
          font-weight: bold;
          color: #78350f;
          cursor: pointer;
          box-shadow: 0 2px 4px rgba(0,0,0,0.05);
          transition: all 0.15s;
        }
        .card.custom-placed {
          background: #7f1d1d;
          color: #fff;
          border-color: #450a0a;
        }
        .card.drag-over {
          background: #fef08a;
          transform: scale(1.08);
        }

        /* Yeni Verilən Plitələr (Palette) */
        .palette-row {
          display: flex;
          gap: 12px;
          background: #f8fafc;
          padding: 12px 20px;
          border-radius: 12px;
          border: 1px solid #e2e8f0;
        }
        .palette-card {
          width: 46px;
          height: 60px;
          background: #7f1d1d;
          border: 2px solid #450a0a;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 22px;
          font-weight: bold;
          color: #fff;
          cursor: grab;
          box-shadow: 0 3px 6px rgba(0,0,0,0.15);
        }
        .palette-card:active { cursor: grabbing; }

        .score-box {
          font-size: 15px;
          font-weight: bold;
          color: #1e293b;
          background: #f1f5f9;
          padding: 8px 16px;
          border-radius: 8px;
        }
      </style>
    </head>
    <body>
      <div class="section-title">Əsas Sıra (Plitəni üzərinə buraxın):</div>
      <div class="board-row" id="board-container"></div>

      <div class="section-title">Yerləşdiriləcək Plitələr:</div>
      <div class="palette-row" id="palette-container">
        <div class="palette-card" draggable="true" data-letter="B" id="p1">B</div>
        <div class="palette-card" draggable="true" data-letter="B" id="p2">B</div>
        <div class="palette-card" draggable="true" data-letter="C" id="p3">C</div>
      </div>

      <div class="score-box" id="score-display">Cari Xal: 0</div>

      <script>
        // Başlanğıc 12 plitə
        let initialBoard = ['A', 'B', 'B', 'C', 'A', 'B', 'C', 'C', 'C', 'B', 'A', 'A', 'A'];
        // Hər indeksdə hansı hərfin olduğu (null olarsa orijinal hərif qalır, yoxsa yeni plitə)
        let currentBoard = [...initialBoard];
        
        // Ehtiyat olaraq palitradakı plitələrin mövcudluğu
        let availablePalette = ['B', 'B', 'C'];
        // Hansı palitra elementinin hara qoyulduğunu izləmək üçün
        let placements = {}; // { boardIndex: paletteIndex }

        const boardContainer = document.getElementById('board-container');

        function calculateScore(board) {
          let score = 0;
          for (let i = 0; i < board.length - 1; i++) {
            if (board[i] === board[i+1]) {
              score += 2; // Yanaşı eyni hərflər 2 xal verir
            }
          }
          return score;
        }

        function notifyParent() {
          window.parent.postMessage({
            type: 'BEBRAS_ANSWER_UPDATE',
            answer: JSON.stringify(currentBoard)
          }, '*');
        }

        function renderBoard() {
          boardContainer.innerHTML = '';
          currentBoard.forEach((letter, idx) => {
            const card = document.createElement('div');
            card.className = 'card' + (Object.values(placements).includes(idx) || isCustom(idx) ? ' custom-placed' : '');
            card.textContent = letter;

            card.addEventListener('dragover', (e) => {
              e.preventDefault();
              card.classList.add('drag-over');
            });
            card.addEventListener('dragleave', () => {
              card.classList.remove('drag-over');
            });
            card.addEventListener('drop', (e) => {
              e.preventDefault();
              card.classList.remove('drag-over');
              const droppedLetter = e.dataTransfer.getData('text/plain');
              if (droppedLetter) {
                currentBoard[idx] = droppedLetter;
                renderBoard();
                notifyParent();
              }
            });

            // Klikləyərək əvvəlki vəziyyətə qaytarmaq
            card.addEventListener('click', () => {
              currentBoard[idx] = initialBoard[idx];
              renderBoard();
              notifyParent();
            });

            boardContainer.appendChild(card);
          });

          const score = calculateScore(currentBoard);
          document.getElementById('score-display').textContent = 'Cari Xal: ' + score;
        }

        function isCustom(idx) {
          return currentBoard[idx] !== initialBoard[idx];
        }

        // Drag events for palette cards
        document.querySelectorAll('.palette-card').forEach((pCard, pIdx) => {
          pCard.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', pCard.dataset.letter);
          });
        });

        renderBoard();
      </script>
    </body>
    </html>
  `,
};

const mockTaskData: BebrasTask = {
  id: 'bebras-beaver-pond-05',
  title: 'Gölməçə ətrafındakı ağaclar',
  description: `
    <p class="mb-3 text-gray-700 leading-relaxed">
      Qunduz Nik qida ehtiyatlarını gölməçənin ətrafındakı ağacların altında gizlətdi. 
      Nik yeməyin harada gizlədildiyini xatırlatmaq üçün kvadratlar şəklində bölünmüş bir xəritə çəkdi. 
      Hər kvadratda ona bitişik kvadratlardakı gizli yeməyi gizlədən ağacların sayı yazılıb.
    </p>
    <div class="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-4 text-sm text-gray-700 space-y-2">
      <p class="font-semibold text-gray-900">Qaydalar:</p>
      <ul class="list-disc pl-5 space-y-1">
        <li>Bitişik kvadrat, diaqonal olaraq da daxil olmaqla, başqa bir kvadratadək toxunan kvadratdır.</li>
        <li>Ümumilikdə 9 ağacın altındadır. Tapşırıq həmin 9 ağacı tapıb üzərinə klikləməkdir.</li>
      </ul>
    </div>
    <p class="text-gray-800 font-medium">
      <strong>Tapşırıq:</strong> Xəritədəki rəqəmlərə əsasən 9 gizli ağacı seçin və yadda saxlayın.
    </s class>
  `,
  // Seçilən 9 ağacın koordinatları (grid indeksləri üzrə)
  currentAnswer: JSON.stringify([
    { r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 2 }, { r: 0, c: 3 }, { r: 0, c: 4 }, { r: 0, c: 5 },
    { r: 1, c: 0 }, { r: 2, c: 0 }, { r: 3, c: 0 }
  ]),
  iframeCode: `
    <!DOCTYPE html>
    <html lang="az">
    <head>
      <meta charset="UTF-8" />
      <style>
        * { box-sizing: border-box; user-select: none; font-family: sans-serif; }
        body {
          margin: 0;
          padding: 16px;
          background: transparent;
          display: flex;
          flex-direction: column;
          gap: 16px;
          align-items: center;
        }
        /* Grid Şəbəkəsi */
        .grid-container {
          display: grid;
          grid-template-columns: repeat(6, 44px);
          grid-template-rows: repeat(6, 44px);
          gap: 3px;
          background: #cbd5e1;
          padding: 3px;
          border-radius: 8px;
        }
        .cell {
          background: #dcfce7;
          border: 1px solid #86efac;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: bold;
          font-size: 15px;
          color: #166534;
          cursor: pointer;
          border-radius: 4px;
          transition: all 0.1s;
        }
        .cell.number-cell {
          background: #e0f2fe;
          border-color: #7dd3fc;
          color: #0369a1;
          cursor: default;
        }
        .cell.tree-cell {
          background: #bbf7d0;
        }
        .cell.tree-cell.selected {
          background: #15803d;
          color: #fff;
          box-shadow: inset 0 0 0 2px #166534;
        }
        .counter-info {
          font-size: 13px;
          font-weight: 600;
          color: #475569;
        }
      </style>
    </head>
    <body>
      <div class="counter-info" id="counter">Seçilmiş ağac sayı: 0 / 9</div>
      
      <!-- Şəbəkə (Ətrafdakı ağaclar və daxildəki rəqəmlər) -->
      <div class="grid-container" id="grid"></div>

      <script>
        // 6x6 Şəbəkə matrisi (Ağaclar kənardadır, daxildə rəqəmlər və ya boş xanalar var)
        // 0: Boş/Ağac seçilə bilən xana, 1: Rəqəm xanası
        const boardLayout = [
          [ {t:1, v:'🌲'}, {t:1, v:'🌲'}, {t:1, v:'🌲'}, {t:1, v:'🌲'}, {t:1, v:'🌲'}, {t:1, v:'🌲'} ],
          [ {t:1, v:'🌲'}, {t:0, r:1, c:1, v:''}, {t:0, r:1, c:2, v:''}, {t:0, r:1, c:3, v:''}, {t:0, r:1, c:4, v:''}, {t:1, v:'🌲'} ],
          [ {t:1, v:'🌲'}, {t:0, r:2, c:1, v:''}, {t:0, r:2, c:2, v:''}, {t:0, r:2, c:3, v:''}, {t:0, r:2, c:4, v:''}, {t:1, v:'🌲'} ],
          [ {t:1, v:'🌲'}, {t:0, r:3, c:1, v:''}, {t:0, r:3, c:2, v:''}, {t:0, r:3, c:3, v:''}, {t:0, r:3, c:4, v:''}, {t:1, v:'🌲'} ],
          [ {t:1, v:'🌲'}, {t:0, r:4, c:1, v:''}, {t:0, r:4, c:2, v:''}, {t:0, r:4, c:3, v:''}, {t:0, r:4, c:4, v:''}, {t:1, v:'🌲'} ],
          [ {t:1, v:'🌲'}, {t:1, v:'🌲'}, {t:1, v:'🌲'}, {t:1, v:'🌲'}, {t:1, v:'🌲'}, {t:1, v:'🌲'} ]
        ];

        // Şəkildəki daxili xanalardakı rəqəmlər (2, 2, 1, 1, 2 və s.)
        // İndekslərə uyğun rəqəmləri yerləşdiririk
        const numbersMap = {
          "1,1": "2", "1,2": "2", "1,3": "1", "1,4": "1", "1,5": "2",
          "2,1": "2",
          "3,1": "3", "3,2": "2", "3,3": "1", "3,4": "2",
          "4,2": "1", "4,4": "1"
        };

        let selectedTrees = {}; // {"r,c": true}

        function notifyParent() {
          const formatted = Object.keys(selectedTrees).map(k => {
            const [r, c] = k.split(',').map(Number);
            return { r, c };
          });
          window.parent.postMessage({
            type: 'BEBRAS_ANSWER_UPDATE',
            answer: JSON.stringify(formatted)
          }, '*');
        }

        function renderGrid() {
          const gridEl = document.getElementById('grid');
          gridEl.innerHTML = '';

          let count = 0;
          for (let r = 0; r < 6; r++) {
            for (let c = 0; c < 6; c++) {
              const cell = document.createElement('div');
              const key = r + ',' + c;
              
              // Kənar xanalar və ya daxili rəqəm xanaları
              const isBorder = (r === 0 || r === 5 || c === 0 || c === 5);
              const num = numbersMap[key];

              if (isBorder) {
                cell.className = 'cell tree-cell' + (selectedTrees[key] ? ' selected' : '');
                cell.textContent = '🌲';
                cell.onclick = () => {
                  if (selectedTrees[key]) {
                    delete selectedTrees[key];
                  } else {
                    selectedTrees[key] = true;
                  }
                  renderGrid();
                  notifyParent();
                };
                if (selectedTrees[key]) count++;
              } else if (num) {
                cell.className = 'cell number-cell';
                cell.textContent = num;
              } else {
                cell.className = 'cell';
                cell.textContent = '';
                cell.style.background = '#f8fafc';
              }

              gridEl.appendChild(cell);
            }
          }

          // Kənar ağacların ümumi seçilmiş sayını yeniləyirik
          let totalSelected = Object.keys(selectedTrees).length;
          document.getElementById('counter').textContent = 'Seçilmiş ağac sayı: ' + totalSelected + ' / 9';
        }

        renderGrid();
      </script>
    </body>
    </html>
  `,
};

export default function BebrasTaskPage() {
  const [task] = useState<BebrasTask>(mockTaskData);
  const [userAnswer, setUserAnswer] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong' | 'incomplete'>('idle');

  // Iframe-dən gələn cavabı dinləyirik
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'BEBRAS_ANSWER_UPDATE') {
        setUserAnswer(event.data.answer);
        setStatus('idle'); // İstifadəçi dəyişiklik etdikdə əvvəlki nəticə bildirişini sıfırlayırıq
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Cavabı yoxlama funksiyası
  const handleVerifyAnswer = () => {
    if (!userAnswer) {
      setStatus('incomplete');
      return;
    }

    try {
      const parsedUser = JSON.parse(userAnswer);
      // Bütün xanaların doldurulduğunu yoxlayırıq
      if (Array.isArray(parsedUser) && parsedUser.includes(null)) {
        setStatus('incomplete');
        return;
      }

      if (userAnswer === task.currentAnswer) {
        setStatus('correct');
      } else {
        setStatus('wrong');
      }
    } catch {
      // Əgər cavab JSON deyilsə, birbaşa string kimi müqayisə edirik
      setStatus(userAnswer === task.currentAnswer ? 'correct' : 'wrong');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        
        {/* Başlıq */}
        <div className="bg-indigo-600 px-6 py-4 flex items-center justify-between">
          <h1 className="text-xl font-bold text-white">{task.title}</h1>
          <span className="text-xs font-medium bg-indigo-500 text-white px-3 py-1 rounded-full">
            Bebras Məsələsi
          </span>
        </div>

        <div className="p-6 space-y-6">
          {/* 1. Məsələnin Şərti (description) */}
          <div
            className="prose max-w-none"
            dangerouslySetInnerHTML={{ __html: task.description }}
          />

          <hr className="border-slate-200" />

          {/* 2. İnteraktiv Cavablama Sahəsi (iframeCode) */}
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 mb-3">
              Cavab Sahəsi
            </h2>
            <div className="border-2 border-dashed border-slate-300 rounded-xl bg-slate-50/50 overflow-hidden">
              <iframe
                srcDoc={task.iframeCode}
                title={task.title}
                className="w-full h-150 min-h-150 border-0"
                sandbox="allow-scripts"
              />
            </div>
          </div>

          {/* Nəticə Bildirişləri */}
          {status === 'correct' && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-3">
              <span className="text-xl">🎉</span>
              <div>
                <p className="font-semibold">Təbriklər! Cavabınız tamamilə düzgündür.</p>
                <p className="text-sm text-emerald-700">Növbəti məsələyə keçə bilərsiniz.</p>
              </div>
            </div>
          )}

          {status === 'wrong' && (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-3">
              <span className="text-xl">❌</span>
              <div>
                <p className="font-semibold">Təəssüf ki, cavab yanlışdır.</p>
                <p className="text-sm text-rose-700">Rənglərin saat əqrəbi istiqamətində hərəkətini yenidən yoxlayın.</p>
              </div>
            </div>
          )}

          {status === 'incomplete' && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center gap-3">
              <span className="text-xl">⚠️</span>
              <p className="font-medium">Zəhmət olmasa kvadratdakı bütün boş xanaları doldurun.</p>
            </div>
          )}

          {/* 3. Yoxlama Düyməsi */}
          <div className="flex items-center justify-between pt-2">
            <div className="text-xs text-slate-400">
              Cari seçim: <code className="text-slate-600">{userAnswer || 'Hələ seçim edilməyib'}</code>
            </div>
            <button
              onClick={handleVerifyAnswer}
              className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-semibold rounded-xl shadow-sm transition-colors cursor-pointer"
            >
              Cavabı Yadda Saxla və Yoxla
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}