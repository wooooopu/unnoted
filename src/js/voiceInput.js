/* ==========================================================================
   記不註 (JiBuZhu) — 語音記帳模組（Web Speech API + 瀏覽器相容防呆）
   ========================================================================== */
(function (global) {
  'use strict';

  const SpeechRecognition = global.SpeechRecognition || global.webkitSpeechRecognition || null;

  let recognition = null;
  let isRecording = false;

  function isSupported() {
    return Boolean(SpeechRecognition);
  }

  function startVoiceCapture({ onInterim, onFinal, onStart, onEnd, onError }) {
    if (!SpeechRecognition) {
      if (onError) {
        onError('此瀏覽器不支援 Web Speech API（建議使用 Chrome / Edge），已為你提供模擬語音示範！');
      }
      return false;
    }

    if (isRecording && recognition) {
      stopVoiceCapture();
      return false;
    }

    try {
      recognition = new SpeechRecognition();
      recognition.lang = 'zh-TW';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let finalTranscript = '';

      recognition.onstart = () => {
        isRecording = true;
        if (onStart) onStart();
      };

      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += transcript;
          } else {
            interim += transcript;
          }
        }
        if (onInterim) onInterim(finalTranscript + interim);
      };

      recognition.onerror = (event) => {
        isRecording = false;
        let msg = '語音辨識發生錯誤，請確認已允許麥克風權限。';
        if (event.error === 'not-allowed') {
          msg = '麥克風權限被拒絕（若是直接雙擊 file:// 開啟，部分瀏覽器會限制麥克風；可改用網址開啟或點下方「模擬語音」測試）。';
        } else if (event.error === 'no-speech') {
          msg = '沒有偵測到語音輸入，請再試一次。';
        }
        if (onError) onError(msg);
        if (onEnd) onEnd();
      };

      recognition.onend = () => {
        isRecording = false;
        if (finalTranscript.trim() && onFinal) {
          onFinal(finalTranscript.trim());
        }
        if (onEnd) onEnd();
      };

      recognition.start();
      return true;
    } catch (e) {
      isRecording = false;
      if (onError) onError('啟動語音辨識失敗：' + (e.message || e));
      return false;
    }
  }

  function stopVoiceCapture() {
    if (recognition && isRecording) {
      try {
        recognition.stop();
      } catch (e) {
        // ignore
      }
    }
    isRecording = false;
  }

  // 模擬語音聽寫示範（方便無麥克風或 file:// 環境下展示語音流暢體驗）
  const SAMPLE_VOICE_LINES = [
    '剛剛去買了一杯大杯拿鐵 95 元',
    '今晚跟朋友吃拉麵 280 元還有買飲料 55 元',
    '今天搭計程車去學校花了 185 塊'
  ];

  function simulateVoiceDictation({ onInterim, onFinal, onStart, onEnd }) {
    const line = SAMPLE_VOICE_LINES[Math.floor(Math.random() * SAMPLE_VOICE_LINES.length)];
    if (onStart) onStart();
    let idx = 0;
    const timer = setInterval(() => {
      idx += 2;
      const partial = line.slice(0, idx);
      if (onInterim) onInterim(partial);
      if (idx >= line.length) {
        clearInterval(timer);
        if (onFinal) onFinal(line);
        if (onEnd) onEnd();
      }
    }, 95);
  }

  global.JBZ_VOICE = {
    isSupported,
    startVoiceCapture,
    stopVoiceCapture,
    simulateVoiceDictation,
    getIsRecording: () => isRecording
  };
})(window);
