import { useEffect, useRef, useState } from 'react';
import { checkVoiceAvailability, transcribeVoiceAudio } from '../agent/api';
import { encodeVoiceWav } from '../agent/voiceAudio';
import workletUrl from './lectureCapture.worklet.js?worker&url';

type RecordingState = 'idle' | 'starting' | 'recording' | 'finishing';
type Segment = { audio?: Blob; text?: string };

interface Capture {
  abort: AbortController;
  context?: AudioContext;
  stream?: MediaStream;
  node?: AudioWorkletNode;
  flushTimer?: number;
  finish?: () => void;
}

function closeCapture(capture: Capture) {
  window.clearTimeout(capture.flushTimer);
  capture.node?.port.close();
  capture.node?.disconnect();
  capture.stream?.getTracks().forEach(track => track.stop());
  if (capture.context && capture.context.state !== 'closed') {
    void capture.context.close().catch(() => undefined);
  }
}

export function useLectureRecording() {
  const current = useRef<Capture | null>(null);
  const segments = useRef<Segment[]>([]);
  const requests = useRef<Promise<void>>(Promise.resolve());
  const [state, setState] = useState<RecordingState>('idle');
  const [error, setError] = useState('');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [failed, setFailed] = useState(0);

  useEffect(() => () => {
    const capture = current.current;
    if (!capture) return;
    current.current = null;
    capture.abort.abort();
    closeCapture(capture);
  }, []);

  function transcribe(segment: Segment, capture: Capture) {
    requests.current = requests.current.then(async () => {
      if (!segment.audio || capture.abort.signal.aborted) return;
      try {
        segment.text = await transcribeVoiceAudio(
          segment.audio, AbortSignal.any([capture.abort.signal, AbortSignal.timeout(60_000)]),
        );
        segment.audio = undefined;
        if (!capture.abort.signal.aborted) {
          setLiveTranscript(segments.current.map(({ text }) => text?.trim()).filter(Boolean).join('\n\n'));
        }
      } catch {
        // Retain the audio until the student retries or accepts the available transcript.
      }
    });
  }

  async function complete(capture: Capture) {
    closeCapture(capture);
    await requests.current;
    if (current.current !== capture) return;
    current.current = null;
    const failures = segments.current.filter(({ audio }) => audio).length;
    setFailed(failures);
    if (!failures && !segments.current.some(({ text }) => text?.trim())) {
      setError(previous => previous || 'No speech was transcribed. Try recording again or paste a transcript.');
    }
    setState('idle');
  }

  function stop() {
    const capture = current.current;
    if (!capture?.node || capture.finish) return;
    setState('finishing');
    capture.finish = () => {
      if (!capture.finish) return;
      capture.finish = undefined;
      void complete(capture);
    };
    capture.flushTimer = window.setTimeout(() => {
      setError('Recording was interrupted. Review the transcript before saving.');
      capture.finish?.();
    }, 1500);
    capture.node.port.postMessage('stop');
    capture.stream?.getTracks().forEach(track => track.stop());
  }

  async function start() {
    if (current.current) return;
    const capture: Capture = { abort: new AbortController() };
    current.current = capture;
    setState('starting');
    setError('');
    setFailed(0);
    setLiveTranscript('');
    segments.current = [];
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext || !window.AudioWorkletNode) {
        throw new Error('Microphone recording is unavailable in this browser. You can paste a transcript.');
      }
      const context = new AudioContext({ sampleRate: 16000 });
      capture.context = context;
      if (context.sampleRate !== 16000) throw new Error('This browser cannot record the audio format Curve needs.');
      await context.resume();
      if (capture.abort.signal.aborted) return;
      await checkVoiceAvailability(AbortSignal.any([capture.abort.signal, AbortSignal.timeout(15_000)]));
      if (capture.abort.signal.aborted) return;
      await context.audioWorklet.addModule(workletUrl);
      if (capture.abort.signal.aborted) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
      capture.stream = stream;
      if (capture.abort.signal.aborted) {
        closeCapture(capture);
        return;
      }
      const source = context.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(context, 'curve-lecture-capture', {
        channelCount: 1,
        channelCountMode: 'explicit',
      });
      capture.node = node;
      node.port.onmessage = ({ data }: MessageEvent<Float32Array | null>) => {
        if (capture.abort.signal.aborted) return;
        if (data === null) {
          capture.finish?.();
        } else if (data.some(sample => Math.abs(sample) > 0.005)) {
          const wav = encodeVoiceWav([data]);
          const segment = { audio: new Blob([new Uint8Array(wav)], { type: 'audio/wav' }) };
          segments.current.push(segment);
          transcribe(segment, capture);
        }
      };
      node.onprocessorerror = () => {
        setError('Recording was interrupted. Review the transcript before saving.');
        if (capture.finish) capture.finish();
        else {
          setState('finishing');
          void complete(capture);
        }
      };
      stream.getAudioTracks().forEach(track => track.addEventListener('ended', stop, { once: true }));
      source.connect(node).connect(context.destination);
      setState('recording');
    } catch (cause) {
      if (capture.abort.signal.aborted) return;
      closeCapture(capture);
      current.current = null;
      setError(cause instanceof Error && cause.name === 'NotAllowedError'
        ? 'Microphone permission was denied. Allow microphone access or paste a transcript.'
        : cause instanceof Error ? cause.message : 'Could not start the microphone.');
      setState('idle');
    }
  }

  function retry() {
    if (current.current) return;
    const capture: Capture = { abort: new AbortController() };
    current.current = capture;
    setState('finishing');
    setError('');
    segments.current.filter(({ audio }) => audio).forEach(segment => transcribe(segment, capture));
    void complete(capture);
  }

  return { state, error, failed, liveTranscript, start, stop, retry };
}
