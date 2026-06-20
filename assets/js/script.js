/* ==========================================================================
   LOGIC TRÒ CHƠI XẾP HÌNH Ô TÔ - PHONG CÁCH CHUYÊN NGHIỆP & MƯỢT MÀ
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    // ---------------------------------------------------------
    // 1. KHAI BÁO CÁC PHẦN TỬ DOM VÀ TRẠNG THÁI
    // ---------------------------------------------------------
    const welcomeModal = document.getElementById('welcome-modal');
    const startBtn = document.getElementById('start-btn');
    const gameContainer = document.getElementById('game-container');
    const musicBtn = document.getElementById('music-btn');
    const resetBtn = document.getElementById('reset-btn');
    const piecesDock = document.getElementById('pieces-dock');
    const targetSlots = document.querySelectorAll('.target-slot');
    const victoryOverlay = document.getElementById('victory-overlay');
    const playAgainBtn = document.getElementById('play-again-btn');
    const victoryCarAnimation = document.getElementById('victory-car-animation');
    
    // Thẻ Audio
    const bgAudio = document.getElementById('bg-audio');
    const victoryAudio = document.getElementById('victory-audio');

    // Trạng thái âm lượng
    let isMuted = false;
    let isGameActive = false;
    let placedCount = 0;
    const totalPieces = 6;

    // Trạng thái kéo thả
    let activePiece = null;
    let dragOffset = { x: 0, y: 0 };
    let dragStartPos = { left: 0, top: 0 };
    let hoverSlot = null;

    // Thiết lập âm lượng mặc định (nhạc nền nhỏ nhẹ, nhạc thắng to hơn)
    bgAudio.volume = 0.25;
    victoryAudio.volume = 0.6;

    // ---------------------------------------------------------
    // 2. KHỞI TẠO VÀ SẮP XẾP GAME (SHUFFLE)
    // ---------------------------------------------------------
    function initGame() {
        // Reset trạng thái
        placedCount = 0;
        victoryOverlay.classList.add('hidden');
        victoryCarAnimation.classList.remove('drive-active');
        
        // Dừng nhạc chiến thắng nếu đang chạy
        victoryAudio.pause();
        victoryAudio.currentTime = 0;
        
        // Phát lại nhạc nền nếu game đang mở
        if (isGameActive && !isMuted) {
            bgAudio.play().catch(err => console.log("Chờ tương tác người dùng: ", err));
        }

        // Xóa các mảnh ghép cũ trong Dock và các ô chứa
        piecesDock.innerHTML = '';
        targetSlots.forEach(slot => {
            slot.innerHTML = '';
            slot.classList.remove('filled', 'hovered');
        });

        // Tạo mảng chỉ số từ 0 -> 5 và xáo trộn ngẫu nhiên (Fisher-Yates)
        const pieceIndices = [0, 1, 2, 3, 4, 5];
        for (let i = pieceIndices.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [pieceIndices[i], pieceIndices[j]] = [pieceIndices[j], pieceIndices[i]];
        }

        // Tạo phần tử mảnh ghép trong HTML
        pieceIndices.forEach(idx => {
            const piece = document.createElement('div');
            piece.classList.add('puzzle-piece');
            piece.dataset.index = idx;
            
            // Tính toán vị trí cắt ảnh (3 cột x 2 hàng)
            const col = idx % 3;
            const row = Math.floor(idx / 3);
            
            // background-position tương ứng cho sprite:
            // Cột: 0 -> 0%, 1 -> 50%, 2 -> 100%
            // Hàng: 0 -> 0%, 1 -> 100%
            const bgX = col === 0 ? 0 : (col === 1 ? 50 : 100);
            const bgY = row === 0 ? 0 : 100;
            piece.style.backgroundPosition = `${bgX}% ${bgY}%`;
            
            // Đăng ký sự kiện pointerdown để xử lý kéo thả (đáp ứng tốt cả touch và mouse)
            piece.addEventListener('pointerdown', onPointerDown);
            
            piecesDock.appendChild(piece);
        });
    }

    // ---------------------------------------------------------
    // 3. TẠO TIẾNG BÍP / TIẾNG POP BẰNG WEB AUDIO API (KHÔNG CẦN TẢI FILE)
    // ---------------------------------------------------------
    function playSoundEffect(type) {
        if (isMuted) return;
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            
            if (type === 'snap') {
                // Tiếng pop cao vui tai khi thả đúng ô
                osc.type = 'sine';
                osc.frequency.setValueAtTime(440, ctx.currentTime); // Note A4
                osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.1); // Slide up to A5
                gain.gain.setValueAtTime(0.15, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.15);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start();
                osc.stop(ctx.currentTime + 0.15);
            } else if (type === 'error') {
                // Tiếng bụp thấp khi thả sai ô và trượt về
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(220, ctx.currentTime); // Note A3
                osc.frequency.setValueAtTime(147, ctx.currentTime + 0.08); // D3
                gain.gain.setValueAtTime(0.15, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start();
                osc.stop(ctx.currentTime + 0.2);
            }
        } catch (e) {
            console.error("Lỗi Web Audio API: ", e);
        }
    }

    // ---------------------------------------------------------
    // 4. CƠ CHẾ KÉO THẢ MƯỢT MÀ SỬ DỤNG POINTER EVENTS
    // ---------------------------------------------------------
    function onPointerDown(e) {
        // Chỉ cho phép kéo chuột trái hoặc chạm tay
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        
        const piece = e.currentTarget;
        if (piece.classList.contains('placed')) return;

        activePiece = piece;
        
        // Lấy kích thước và vị trí thực tế trên màn hình trước khi đổi sang fixed position
        const rect = piece.getBoundingClientRect();
        
        // Tính toán khoảng lệch từ vị trí trỏ đến góc trên bên trái mảnh ghép
        dragOffset.x = e.clientX - rect.left;
        dragOffset.y = e.clientY - rect.top;
        
        // Lưu vị trí gốc ban đầu trong khay chứa
        dragStartPos.left = rect.left;
        dragStartPos.top = rect.top;

        // Chuyển sang fixed để kéo mượt khắp màn hình mà không bị ảnh hưởng bởi layout dock
        piece.style.position = 'fixed';
        piece.style.width = `${rect.width}px`;
        piece.style.height = `${rect.height}px`;
        piece.style.left = `${rect.left}px`;
        piece.style.top = `${rect.top}px`;
        piece.style.margin = '0';
        piece.style.transition = 'none'; // Tắt hiệu ứng trượt tạm thời để theo kịp tay
        
        piece.classList.add('dragging');
        
        // Yêu cầu bắt pointer để có thể nhận sự kiện ngay cả khi di chuột ra ngoài biên mảnh ghép
        piece.setPointerCapture(e.pointerId);
        
        // Đăng ký tiếp các sự kiện di chuyển và nhả chuột vào chính mảnh ghép đó
        piece.addEventListener('pointermove', onPointerMove);
        piece.addEventListener('pointerup', onPointerUp);
        piece.addEventListener('pointercancel', onPointerUp);
    }

    function onPointerMove(e) {
        if (activePiece !== e.currentTarget) return;

        // Tính toán vị trí mới của góc trái mảnh ghép
        const x = e.clientX - dragOffset.x;
        const y = e.clientY - dragOffset.y;
        
        activePiece.style.left = `${x}px`;
        activePiece.style.top = `${y}px`;

        // Tìm ô đích khớp với chỉ số của mảnh ghép đang kéo
        const targetIdx = activePiece.dataset.index;
        const targetSlot = document.querySelector(`.target-slot[data-index="${targetIdx}"]`);
        
        if (targetSlot) {
            const slotRect = targetSlot.getBoundingClientRect();
            const pieceRect = activePiece.getBoundingClientRect();
            
            // Tính khoảng cách tâm mảnh ghép tới tâm ô đích
            const pieceCenter = {
                x: pieceRect.left + pieceRect.width / 2,
                y: pieceRect.top + pieceRect.height / 2
            };
            const slotCenter = {
                x: slotRect.left + slotRect.width / 2,
                y: slotRect.top + slotRect.height / 2
            };
            
            const dist = Math.hypot(pieceCenter.x - slotCenter.x, pieceCenter.y - slotCenter.y);
            // Ngưỡng hít: Bằng 75% chiều rộng của ô đích hoặc tối thiểu 60px
            const snapThreshold = Math.max(60, slotRect.width * 0.75);

            if (dist < snapThreshold) {
                targetSlot.classList.add('hovered');
                hoverSlot = targetSlot;
            } else {
                targetSlot.classList.remove('hovered');
                if (hoverSlot === targetSlot) hoverSlot = null;
            }
        }
    }

    function onPointerUp(e) {
        if (activePiece !== e.currentTarget) return;

        const piece = activePiece;
        
        // Giải phóng bắt pointer
        piece.releasePointerCapture(e.pointerId);
        piece.classList.remove('dragging');
        
        piece.removeEventListener('pointermove', onPointerMove);
        piece.removeEventListener('pointerup', onPointerUp);
        piece.removeEventListener('pointercancel', onPointerUp);
        
        activePiece = null;

        const targetIdx = piece.dataset.index;
        const targetSlot = document.querySelector(`.target-slot[data-index="${targetIdx}"]`);
        
        if (hoverSlot && hoverSlot === targetSlot) {
            // HÍT VÀO ĐÚNG VỊ TRÍ
            targetSlot.classList.remove('hovered');
            targetSlot.classList.add('filled');
            piece.classList.add('placed');
            
            // Đưa mảnh ghép vào làm con của ô đích, reset style để tự động co giãn theo ô đích
            targetSlot.appendChild(piece);
            piece.removeAttribute('style'); // Xóa toàn bộ tọa độ fixed
            
            // Gán lại background-position cho khớp
            const col = parseInt(targetIdx) % 3;
            const row = Math.floor(parseInt(targetIdx) / 3);
            const bgX = col === 0 ? 0 : (col === 1 ? 50 : 100);
            const bgY = row === 0 ? 0 : 100;
            piece.style.backgroundPosition = `${bgX}% ${bgY}%`;
            
            playSoundEffect('snap');
            placedCount++;
            hoverSlot = null;
            
            // Kiểm tra chiến thắng
            if (placedCount === totalPieces) {
                triggerVictory();
            }
        } else {
            // THẢ SAI HOẶC NGOÀI Ô ĐÍCH -> Trượt về vị trí cũ trong Dock
            if (targetSlot) targetSlot.classList.remove('hovered');
            hoverSlot = null;
            
            playSoundEffect('error');
            
            // Kích hoạt transition mượt để trượt về
            piece.style.transition = 'left 0.3s cubic-bezier(0.25, 0.8, 0.25, 1), top 0.3s cubic-bezier(0.25, 0.8, 0.25, 1)';
            piece.style.left = `${dragStartPos.left}px`;
            piece.style.top = `${dragStartPos.top}px`;
            
            // Chờ hiệu ứng trượt hoàn tất rồi trả về trạng thái tĩnh trong Dock
            setTimeout(() => {
                // Nếu trong lúc trượt bé lại bấm kéo tiếp thì không reset style tĩnh
                if (!piece.classList.contains('dragging') && !piece.classList.contains('placed')) {
                    piece.removeAttribute('style');
                    // Phải thiết lập lại background-position
                    const col = parseInt(targetIdx) % 3;
                    const row = Math.floor(parseInt(targetIdx) / 3);
                    const bgX = col === 0 ? 0 : (col === 1 ? 50 : 100);
                    const bgY = row === 0 ? 0 : 100;
                    piece.style.backgroundPosition = `${bgX}% ${bgY}%`;
                }
            }, 300);
        }
    }

    // ---------------------------------------------------------
    // 5. HIỆU ỨNG CHIẾN THẮNG & ĂN MỪNG
    // ---------------------------------------------------------
    function triggerVictory() {
        // Trì hoãn 3 giây để trẻ chiêm ngưỡng và kiểm tra kết quả xếp xe hoàn chỉnh
        setTimeout(() => {
            // Tắt nhạc nền từ từ (fade out) sau đó dừng
            let currentVol = bgAudio.volume;
            const fadeInterval = setInterval(() => {
                if (currentVol > 0.05) {
                    currentVol -= 0.05;
                    bgAudio.volume = currentVol;
                } else {
                    clearInterval(fadeInterval);
                    bgAudio.pause();
                    bgAudio.volume = 0.25; // Reset lại âm lượng chuẩn cho lần sau
                }
            }, 100);

            // Kích hoạt pháo hoa giấy confetti
            createConfetti();

            // Mở màn hình chiến thắng (overlay)
            victoryOverlay.classList.remove('hidden');
            
            // Phát nhạc chiến thắng
            if (!isMuted) {
                victoryAudio.play().catch(err => console.log("Không tự động phát được nhạc chiến thắng: ", err));
            }
            
            // Chạy hiệu ứng ô tô chạy trên đường phố
            victoryCarAnimation.classList.add('drive-active');
        }, 3000); // 3000ms = 3 giây trì hoãn
    }

    // Tạo pháo confetti rơi tự do
    function createConfetti() {
        // Xóa confetti cũ nếu có
        const oldConfetti = document.querySelectorAll('.confetti');
        oldConfetti.forEach(c => c.remove());

        const colors = ['#ff6b6b', '#4dadf7', '#51cf66', '#fcc419', '#cc5de8', '#ff922b', '#20c997'];
        
        for (let i = 0; i < 80; i++) {
            const confetti = document.createElement('div');
            confetti.classList.add('confetti');
            
            // Random kích thước, màu sắc và vị trí
            const size = Math.random() * 8 + 8;
            confetti.style.width = `${size}px`;
            confetti.style.height = `${size}px`;
            confetti.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
            
            // Vị trí nằm ngang
            confetti.style.left = `${Math.random() * 100}vw`;
            
            // Độ trễ và thời gian rơi ngẫu nhiên
            const duration = Math.random() * 3 + 2; // 2s -> 5s
            const delay = Math.random() * 1.5; // 0s -> 1.5s
            
            confetti.style.animationDuration = `${duration}s`;
            confetti.style.animationDelay = `${delay}s`;
            
            // Thêm hình xoay ngẫu nhiên
            confetti.style.transform = `rotate(${Math.random() * 360}deg)`;
            
            victoryOverlay.appendChild(confetti);
        }
    }

    // ---------------------------------------------------------
    // 6. XỬ LÝ SỰ KIỆN NÚT BẤM (CONTROLS)
    // ---------------------------------------------------------
    
    // Nút Bắt đầu từ màn hình chào mừng
    startBtn.addEventListener('click', () => {
        welcomeModal.classList.add('hidden');
        gameContainer.classList.remove('hidden');
        isGameActive = true;
        
        // Khởi động nhạc nền
        if (!isMuted) {
            bgAudio.play().catch(err => console.log("Không thể tự động phát nhạc nền: ", err));
        }
        
        initGame();
    });

    // Bật/Tắt nhạc nền
    musicBtn.addEventListener('click', () => {
        isMuted = !isMuted;
        if (isMuted) {
            // Mute
            bgAudio.pause();
            victoryAudio.pause();
            musicBtn.innerHTML = '<i class="fa-solid fa-volume-xmark"></i>';
            musicBtn.style.borderColor = '#ff6b6b';
        } else {
            // Unmute
            musicBtn.innerHTML = '<i class="fa-solid fa-volume-high"></i>';
            musicBtn.style.borderColor = 'var(--secondary-color)';
            
            if (victoryOverlay.classList.contains('hidden')) {
                bgAudio.play().catch(e => console.log(e));
            } else {
                victoryAudio.play().catch(e => console.log(e));
            }
        }
    });

    // Nút Chơi lại (Reset game ở header)
    resetBtn.addEventListener('click', () => {
        initGame();
    });

    // Nút chơi lại tại màn hình chiến thắng
    playAgainBtn.addEventListener('click', () => {
        initGame();
    });

    // ---------------------------------------------------------
    // 7. KHỞI CHẠY LẦN ĐẦU TIÊN
    // ---------------------------------------------------------
    // Sẵn sàng tài nguyên nhưng chưa cho chạy nhạc cho đến khi click "Bắt đầu chơi"
    initGame();
});
