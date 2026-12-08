import { useEffect, useRef, useState } from 'react';

function parseValue(value) {
  const text = String(value);
  const match = text.match(/-?\d+(?:\.\d+)?/);
  if (!match) return { target: null, prefix: '', suffix: text };
  const target = Number(match[0]);
  return {
    target,
    prefix: text.slice(0, match.index),
    suffix: text.slice(match.index + match[0].length),
  };
}

export default function CountUp({ value, duration = 1200 }) {
  const ref = useRef(null);
  const { target, prefix, suffix } = parseValue(value);
  const [display, setDisplay] = useState(target === null ? value : `${prefix}0${suffix}`);

  useEffect(() => {
    if (target === null) {
      setDisplay(value);
      return;
    }
    const el = ref.current;
    const reduce = typeof window !== 'undefined' && window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || typeof IntersectionObserver === 'undefined' || !el) {
      setDisplay(value);
      return;
    }
    let frame = 0;
    let started = false;
    const animate = () => {
      const startedAt = performance.now();
      const step = (now) => {
        const progress = Math.min(1, (now - startedAt) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        const decimals = Number.isInteger(target) ? 0 : 1;
        setDisplay(`${prefix}${(target * eased).toFixed(decimals)}${suffix}`);
        if (progress < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting) && !started) {
        started = true;
        animate();
        observer.disconnect();
      }
    }, { threshold: 0.4 });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [target, value, duration, prefix, suffix]);

  return <span ref={ref}>{display}</span>;
}
