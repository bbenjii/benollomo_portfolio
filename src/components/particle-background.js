"use client";

import {useEffect, useRef} from "react";

function createParticle(width, height) {
    return {
        x: Math.random() * width,
        y: Math.random() * height,
        radius: Math.random() < 0.5 ? 1 : 2,
        vx: (Math.random() - 0.5) * 24,
        vy: (Math.random() - 0.5) * 24,
        opacity: 0.1 + Math.random() * 0.6,
        parallax: 0.015 + Math.random() * 0.04,
        fade: 0,
    };
}

export default function ParticleBackground() {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        const context = canvas.getContext("2d");
        if (!context) return;

        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
        const hasMouse = window.matchMedia("(any-hover: hover)");
        const target = {x: 0, y: 0};
        const offset = {x: 0, y: 0};
        let mouseActive = false;
        let particles, width, height, frame, previousTime;

        function draw(time) {
            const dt = Math.min((time - previousTime) / 1000, 0.05);
            previousTime = time;
            const driftTime = reducedMotion.matches ? dt * 0.5 : dt;
            const easing = 1 - Math.exp(-0.75 * dt);
            offset.x += ((mouseActive ? target.x - width / 2 : 0) - offset.x) * easing;
            offset.y += ((mouseActive ? target.y - height / 2 : 0) - offset.y) * easing;

            context.clearRect(0, 0, width, height);
            context.fillStyle = "#dfe6e9";
            for (const [index, dot] of particles.entries()) {
                dot.x += dot.vx * driftTime;
                dot.y += dot.vy * driftTime;
                const x = dot.x + offset.x * dot.parallax;
                const y = dot.y + offset.y * dot.parallax;
                const edge = Math.min(x, width - x, y, height - y);
                if (Math.min(dot.x, width - dot.x, dot.y, height - dot.y) < -dot.radius) {
                    particles[index] = createParticle(width, height);
                    continue;
                }
                dot.fade = Math.min(1, dot.fade + dt * 2);
                const distance = Math.hypot(target.x - x, target.y - y);
                const highlight = mouseActive ? 0.5 * Math.max(0, 1 - distance / 360) : 0;
                context.globalAlpha = Math.min(1, dot.opacity + highlight) * dot.fade * Math.max(0, Math.min(1, edge / 20));
                context.beginPath();
                context.arc(x, y, dot.radius, 0, Math.PI * 2);
                context.fill();
            }
            frame = requestAnimationFrame(draw);
        }

        function resize() {
            cancelAnimationFrame(frame);
            width = canvas.clientWidth;
            height = canvas.clientHeight;
            const scale = window.devicePixelRatio || 1;
            canvas.width = Math.round(width * scale);
            canvas.height = Math.round(height * scale);
            context.setTransform(scale, 0, 0, scale, 0, 0);
            particles = Array.from({length: 50}, () => ({
                ...createParticle(width, height),
                fade: 1,
            }));
            previousTime = performance.now();
            draw(previousTime);
        }

        function move(event) {
            if (!hasMouse.matches || event.sourceCapabilities?.firesTouchEvents) return;
            mouseActive = true;
            target.x = event.clientX;
            target.y = event.clientY;
        }

        function leave() {
            mouseActive = false;
            target.x = 0;
            target.y = 0;
        }

        resize();
        window.addEventListener("resize", resize);
        window.addEventListener("mousemove", move);
        document.documentElement.addEventListener("mouseleave", leave);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener("resize", resize);
            window.removeEventListener("mousemove", move);
            document.documentElement.removeEventListener("mouseleave", leave);
        };
    }, []);

    return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 h-full w-full" />;
}
