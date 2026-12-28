import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Award, Check, Lock, X } from 'lucide-react';
import { ALL_ACHIEVEMENTS } from '../types/game';
import { soundFX } from '../utils/sound';
import { getStageSize } from '../utils/viewport';
import { SketchButton, SketchFrame, SketchScrollArea } from './SketchUI';

interface AchievementsModalProps {
  open: boolean;
  unlockedAch: string[];
  onClose: () => void;
}

export const AchievementsModal: React.FC<AchievementsModalProps> = ({
  open,
  unlockedAch,
  onClose,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 bg-[#fffef8]/85 flex items-center justify-center p-4 z-[60]"
          onClick={() => {
            soundFX.playModalToggle(false);
            onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 26 }}
            className="max-w-[400px] w-full overflow-visible"
            onClick={(e) => e.stopPropagation()}
          >
            <SketchFrame
              seed={701}
              fill="#fffef8"
              stroke="#261810"
              strokeWidth={2.6}
              shadowOffset={7}
              wobble={1.0}
              className="w-full p-4 pt-3 sm:p-5 sm:pt-4 overflow-visible"
            >
              <div className="flex items-center justify-between mb-2.5 sm:mb-4">
                <div className="flex items-center gap-2 text-lg font-bold text-[#261810]">
                  <Award className="w-5 h-5" />
                  <span className="hc-title tabular-nums">
                    thành tựu (<span className="font-num">{unlockedAch.length}</span>/
                    <span className="font-num">{ALL_ACHIEVEMENTS.length}</span>)
                  </span>
                </div>
                <SketchButton
                  variant="secondary"
                  seed={705}
                  shadowOffset={2}
                  ariaLabel="đóng"
                  onClick={() => {
                    soundFX.playModalToggle(false);
                    onClose();
                  }}
                  className="w-8 h-8 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </SketchButton>
              </div>

              <SketchScrollArea
                maxHeight={Math.max(120, getStageSize().height - 135)}
                seed={709}
                className="pr-1"
              >
                <div className="flex flex-col gap-2 sm:gap-3 overflow-visible">
                  {ALL_ACHIEVEMENTS.map((ach, idx) => {
                    const isUnlocked = unlockedAch.includes(ach.id);
                    return (
                      <SketchFrame
                        key={ach.id}
                        seed={720 + idx * 17}
                        fill={isUnlocked ? '#fffef8' : '#f6f4e8'}
                        stroke={isUnlocked ? '#261810' : '#bdbdbd'}
                        strokeWidth={isUnlocked ? 2.1 : 1.6}
                        shadowOffset={isUnlocked ? 3 : 0}
                        wobble={0.8}
                        className={`px-3 py-2 sm:px-3.5 sm:py-2.5 overflow-visible ${
                          isUnlocked ? 'text-[#261810]' : 'text-[#7f6857]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 overflow-visible">
                          <div className="shrink-0 w-5 h-5 flex items-center justify-center">
                            {isUnlocked ? (
                              <Check className="w-4 h-4" />
                            ) : (
                              <Lock className="w-4 h-4" />
                            )}
                          </div>
                          <div
                            className={`text-sm font-bold ${
                              isUnlocked && ach.overflow ? 'whitespace-nowrap' : ''
                            }`}
                          >
                            {isUnlocked ? ach.title : '???'}
                          </div>
                        </div>
                      </SketchFrame>
                    );
                  })}
                </div>
              </SketchScrollArea>
            </SketchFrame>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
