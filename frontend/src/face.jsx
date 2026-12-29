import React, { useEffect, useRef, useState } from 'react';

// Finds the face, asks for a small head turn (so a printed photo is not enough), then makes 128 numbers from it.
// The picture never leaves the computer.
let ready;
const load = () => (ready ||= (async () => {
  const f = await import('@vladmandic/face-api');
  try { await f.tf.setBackend('webgl'); } catch { await f.tf.setBackend('cpu'); }
  await f.tf.ready();
  await Promise.all([f.nets.tinyFaceDetector.loadFromUri('models'), f.nets.faceLandmark68Net.loadFromUri('models'), f.nets.faceRecognitionNet.loadFromUri('models')]);
  return f;
})().catch((e) => { ready = null; throw e; }));

export default function FaceCheck({ first, onFace, onCancel }) {
  const video = useRef(null);
  const [text, setText] = useState('Starting the camera...');
  const [step, setStep] = useState(0);
  const [bad, setBad] = useState('');
  const [round, setRound] = useState(0);
  useEffect(() => {
    let stop = false; let stream;
    (async () => {
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' } }); } catch { return setBad('The camera did not open. Allow the camera for this website, close other apps that use it, then try again.'); }
      if (stop) return stream.getTracks().forEach((t) => t.stop());
      video.current.srcObject = stream;
      await video.current.play().catch(() => {});
      setText('Loading Face ID...');
      let f;
      try { f = await load(); } catch { return setBad('Face ID could not load. Check the internet and try again.'); }
      const prints = []; let straight = null; let turned = false; const until = Date.now() + 60000;
      while (!stop && Date.now() < until) {
        const all = await f.detectAllFaces(video.current, new f.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 })).withFaceLandmarks().withFaceDescriptors();
        if (stop) return;
        all.sort((a, b) => b.detection.box.width - a.detection.box.width);
        if (!all.length) setText('Put your face inside the circle, in good light.');
        else if (all[1]?.detection.box.width > all[0].detection.box.width * 0.6) setText('Only one person should be in front of the camera.');
        else if (all[0].detection.box.width < 110) setText('Come a little closer.');
        else {
          const p = all[0].landmarks.positions;
          const side = (p[30].x - p[0].x) / (p[16].x - p[0].x); // 0.5 when looking straight
          if (straight === null || prints.length < 4) {
            if (side > 0.35 && side < 0.65) { prints.push(all[0].descriptor); straight = straight === null ? side : (straight + side) / 2; }
            setText('Look straight at the camera.');
          } else if (!turned) {
            setStep(1); setText('Now turn your head slowly to one side.');
            if (Math.abs(side - straight) > 0.1) turned = true;
          } else {
            setStep(2); setText(first ? 'Saving your face...' : 'Checking...');
            try { await onFace([...prints[0]].map((_, i) => prints.reduce((a, d) => a + d[i], 0) / prints.length)); } catch (e) { if (!stop) setBad(e.message); }
            return;
          }
        }
        await new Promise((r) => setTimeout(r, 120));
      }
      if (!stop) setBad('The face check took too long. Please try again.');
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [round]);
  return (
    <div className="face">
      <div className={`ring s${step}`}><video ref={video} muted playsInline /></div>
      <h2>{first ? 'Set up Face ID' : 'Face ID'}</h2>
      {bad ? <><p role="alert" className="bad">{bad}</p><button className="btn" onClick={() => { setBad(''); setStep(0); setRound(round + 1); }}>Try again</button></> : <p role="status">{text}</p>}
      {first && !bad && <p className="small">Only numbers that describe your face are saved, not your picture.</p>}
      <button className="link" onClick={onCancel}>Back to sign in</button>
    </div>
  );
}
