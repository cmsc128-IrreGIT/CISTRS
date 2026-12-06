import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

type AuthPanelProps = {
    children: ReactNode;
    labelled_by: string;
};

export default function AuthPanel({ children, labelled_by }: AuthPanelProps) {
    const reduce_motion = useReducedMotion();

    return (
        <motion.section
            aria-labelledby={labelled_by}
            initial={reduce_motion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="w-full min-w-0 max-w-md rounded-2xl border border-slate-200/80 bg-white p-4 text-[#0b2238] min-[25rem]:p-6 shadow-[0_16px_48px_rgba(7,23,36,0.22),0_4px_12px_rgba(7,23,36,0.10)] sm:p-8"
        >
            {children}
        </motion.section>
    );
}
