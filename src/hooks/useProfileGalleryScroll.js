import { useCallback, useLayoutEffect, useRef, useState } from 'react';

const PROFILE_GALLERY_SCROLL_OFFSET = 96;

export default function useProfileGalleryScroll(activeSection) {
  const sectionTabsRef = useRef(null);
  const scrollSpacerRef = useRef(null);
  const [scrollRequest, setScrollRequest] = useState(0);
  const [scrollSpacerHeight, setScrollSpacerHeight] = useState(0);

  const requestScroll = useCallback(() => {
    setScrollRequest((request) => request + 1);
  }, []);

  useLayoutEffect(() => {
    if (scrollRequest === 0) return undefined;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let scrollFrame;
    const measureFrame = window.requestAnimationFrame(() => {
      const sectionTabs = sectionTabsRef.current;
      if (!sectionTabs) return;

      const desiredScrollTop = Math.max(
        0,
        sectionTabs.getBoundingClientRect().top +
          window.scrollY -
          PROFILE_GALLERY_SCROLL_OFFSET
      );
      const pageHeight = Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight
      );
      const existingSpacerHeight =
        Number.parseFloat(scrollSpacerRef.current?.style.height || '0') ||
        scrollSpacerRef.current?.offsetHeight ||
        0;
      const maxScrollTop = Math.max(
        0,
        pageHeight - window.innerHeight - existingSpacerHeight
      );
      setScrollSpacerHeight(Math.max(0, desiredScrollTop - maxScrollTop));

      scrollFrame = window.requestAnimationFrame(() => {
        const top =
          sectionTabs.getBoundingClientRect().top +
          window.scrollY -
          PROFILE_GALLERY_SCROLL_OFFSET;
        window.scrollTo({
          top: Math.max(0, top),
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
        });
      });
    });

    return () => {
      window.cancelAnimationFrame(measureFrame);
      if (scrollFrame) window.cancelAnimationFrame(scrollFrame);
    };
  }, [activeSection, scrollRequest]);

  return {
    sectionTabsRef,
    scrollSpacerRef,
    scrollSpacerHeight,
    requestScroll,
  };
}
