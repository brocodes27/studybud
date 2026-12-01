// @ts-nocheck
import { supabase } from './supabase';

export class TTSService {
    private static instance: TTSService;

    private constructor() { }

    static getInstance() {
        if (!TTSService.instance) {
            TTSService.instance = new TTSService();
        }
        return TTSService.instance;
    }

    async getAudioUrl(text: string, voiceIdOrGender: string = "default"): Promise<string | null> {
        if (!text) return null;

        try {
            // Unicode-safe base64 encoding for cache key
            const safeBtoa = (str: string) => {
                return btoa(encodeURIComponent(str).replace(/%([0-9A-F]{2})/g,
                    function toSolidBytes(match, p1) {
                        return String.fromCharCode(parseInt(p1, 16));
                    }));
            };
            const cacheKey = `tts_inworld_v1_${safeBtoa(text).slice(0, 32)}_${voiceIdOrGender}`;
            const cached = sessionStorage.getItem(cacheKey);
            if (cached) return cached;

            const { data, error } = await supabase.functions.invoke('tts-speech', {
                body: { text, voice: voiceIdOrGender },
            });
            if (error) throw error;

            if (typeof data?.audioContent === 'string') {
                const audioSrc = `data:audio/mp3;base64,${data.audioContent}`;
                sessionStorage.setItem(cacheKey, audioSrc);
                return audioSrc;
            }

            return null;

        } catch (error: any) {
            console.error('[TTS] Inworld TTS failed, switching to fallback:', error);

            // Fallback: Google Translate
            try {
                const encodedText = encodeURIComponent(text.slice(0, 200));
                return `https://translate.googleapis.com/translate_tts?client=gtx&ie=UTF-8&tl=en&dt=t&q=${encodedText}`;
            } catch (e) {
                return null;
            }
        }
    }
}
