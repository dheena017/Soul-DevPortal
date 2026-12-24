import React, { useEffect, useRef, useState } from 'react';
import {
  FileAudio,
  ListMusic,
  Mic,
  MicOff,
  Music,
  Pause,
  Play,
  Repeat1,
  RotateCcw,
  ScrollText,
  Shuffle,
  SkipBack,
  SkipForward,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { MusicPlayMode, PersistentGameState } from '../../types/game';
import { DUNGEON_MUSIC_TRACKS, getMusicTrackById } from '../../engine/musicTracks';
import { dungeonMusic, type MusicPlayerSnapshot } from '../../engine/musicPlayer';

interface MusicPlayerModalProps {
  state: PersistentGameState;
  onToggleMusic: () => void;
  onToggleVocals: () => void;
  onSelectTrack: (trackId: string) => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onSetVolume: (volume: number) => void;
  onSetMode: (mode: MusicPlayMode) => void;
  onClose: () => void;
}

const MODE_OPTIONS: { id: MusicPlayMode; label: string; icon: React.ReactNode }[] = [
  { id: 'playlist', label: 'Playlist', icon: <ListMusic className="h-3.5 w-3.5" /> },
  { id: 'loop_one', label: 'Loop', icon: <Repeat1 className="h-3.5 w-3.5" /> },
  { id: 'shuffle', label: 'Shuffle', icon: <Shuffle className="h-3.5 w-3.5" /> },
];

export const MusicPlayerModal: React.FC<MusicPlayerModalProps> = ({
  state,
  onToggleMusic,
  onToggleVocals,
  onSelectTrack,
  onNextTrack,
  onPrevTrack,
  onSetVolume,
  onSetMode,
  onClose,
}) => {
  const {
    musicEnabled,
    vocalsEnabled,
    musicVolume,
    musicTrackId,
    musicMode,
    reducedMotion,
  } = state.settings;

  const [musicSnap, setMusicSnap] = useState<MusicPlayerSnapshot>(() =>
    dungeonMusic.getSnapshot()
  );
  const [showAllLyrics, setShowAllLyrics] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMusicSnap(dungeonMusic.getSnapshot());
    return dungeonMusic.subscribe((snap) => {
      setMusicSnap(snap);
    });
  }, []);

  const activeTrack = getMusicTrackById(musicTrackId);
  const volumePct = Math.round(musicVolume * 100);
  const activeCustomFile = musicSnap.customAudioNames[activeTrack.id] ?? null;
  const activeLyricIdx =
    musicSnap.trackId === activeTrack.id ? musicSnap.currentLyricIndex : 0;
  const activeSection =
    musicSnap.trackId === activeTrack.id ? musicSnap.section : 'Verse';

  const handleLoadAudioFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    dungeonMusic.loadCustomAudioForTrack(activeTrack.id, file);
    if (!musicEnabled) {
      onToggleMusic();
    }
    e.target.value = '';
  };

  const lyrics = activeTrack.lyrics;
  const prevLine = activeLyricIdx > 0 ? lyrics[activeLyricIdx - 1] : null;
  const currentLine = lyrics[activeLyricIdx] ?? '';
  const nextLine =
    activeLyricIdx + 1 < lyrics.length ? lyrics[activeLyricIdx + 1] : lyrics[0] ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="music-player-modal-title"
    >
      <div className="w-full max-w-xl max-h-[92vh] flex flex-col rounded-lg border border-[#3A332C] bg-[#1D1A17] shadow-2xl overflow-hidden">
        {/* Hidden File Input for optional local MP3/WAV/OGG loading */}
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          onChange={handleLoadAudioFile}
          className="hidden"
        />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#3A332C] px-5 py-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-md border border-[#E5A93B]/50 bg-[#26221E] flex items-center justify-center">
              <Music className="h-4 w-4 text-[#F5C768]" />
            </div>
            <div>
              <h2
                id="music-player-modal-title"
                className="font-display text-base font-bold text-[#F4EFE6] leading-tight"
              >
                Dungeon Jukebox
              </h2>
              <p className="text-[11px] text-[#A89F91]">
                10 Original Vault Soundtracks &amp; Synced Lyrics
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close music player"
            className="rounded p-1 text-[#A89F91] hover:bg-[#26221E] hover:text-[#F4EFE6] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Now Playing Deck */}
        <div className="border-b border-[#3A332C] bg-[#161311] px-5 py-3.5 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-mono-nums text-[#A89F91]">
                <span style={{ color: activeTrack.accentColor }} className="font-bold">
                  SONG {String(activeTrack.number).padStart(2, '0')} / 10
                </span>
                <span>·</span>
                <span>{activeTrack.keyLabel}</span>
                <span>·</span>
                <span>{activeTrack.bpm} BPM</span>
              </div>
              <div className="mt-0.5 font-display text-lg font-bold text-[#F4EFE6] truncate">
                {activeTrack.title}
              </div>
              <div className="text-xs text-[#A89F91] truncate">
                {activeCustomFile ? `Custom Audio: ${activeCustomFile}` : activeTrack.mood}
              </div>
            </div>

            {/* Subtle Equalizer Indicator */}
            <div
              className="flex items-end gap-1 h-7 px-2.5 py-1 rounded border border-[#3A332C] bg-[#1D1A17] shrink-0"
              aria-hidden="true"
            >
              {[0.55, 0.9, 0.65, 1, 0.7].map((h, i) => (
                <span
                  key={i}
                  className={`w-1 rounded-sm transition-all ${
                    musicEnabled && !reducedMotion ? 'animate-pulse' : ''
                  }`}
                  style={{
                    height: musicEnabled ? `${Math.round(h * 18)}px` : '4px',
                    backgroundColor: musicEnabled ? activeTrack.accentColor : '#52473D',
                    animationDelay: `${i * 140}ms`,
                  }}
                />
              ))}
            </div>
          </div>

          {/* Transport Controls, Vocals Toggle & Play Mode */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onPrevTrack}
                title="Previous Song"
                aria-label="Previous song"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#3A332C] bg-[#26221E] text-[#D6CEC2] hover:border-[#E5A93B]/60 hover:text-[#F4EFE6] transition-colors cursor-pointer"
              >
                <SkipBack className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={onToggleMusic}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3.5 text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  musicEnabled
                    ? 'bg-[#E5A93B] text-[#141210] hover:bg-[#F5C768]'
                    : 'bg-[#2EA06B] text-[#141210] hover:bg-[#38B87C]'
                }`}
              >
                {musicEnabled ? (
                  <>
                    <Pause className="h-3.5 w-3.5 fill-current" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" />
                    Play Song
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onNextTrack}
                title="Next Song"
                aria-label="Next song"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#3A332C] bg-[#26221E] text-[#D6CEC2] hover:border-[#E5A93B]/60 hover:text-[#F4EFE6] transition-colors cursor-pointer"
              >
                <SkipForward className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={onToggleVocals}
                title={vocalsEnabled ? 'Mute Backing Choir Synth' : 'Enable Backing Choir Synth'}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  vocalsEnabled
                    ? 'border-[#E5A93B]/60 bg-[#2A2218] text-[#F5C768]'
                    : 'border-[#3A332C] bg-[#221E1A] text-[#A89F91] hover:text-[#F4EFE6]'
                }`}
              >
                {vocalsEnabled ? (
                  <Mic className="h-3.5 w-3.5" />
                ) : (
                  <MicOff className="h-3.5 w-3.5" />
                )}
                <span>Choir {vocalsEnabled ? 'On' : 'Off'}</span>
              </button>
            </div>

            {/* Playback Mode Switcher */}
            <div
              className="inline-flex rounded-md border border-[#3A332C] bg-[#141210] p-0.5 gap-0.5"
              role="group"
              aria-label="Music playback mode"
            >
              {MODE_OPTIONS.map((opt) => {
                const active = musicMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSetMode(opt.id)}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#26221E] text-[#F5C768]'
                        : 'text-[#A89F91] hover:text-[#F4EFE6]'
                    }`}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Music Volume Slider */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onSetVolume(musicVolume > 0 ? 0 : 0.45)}
              aria-label={musicVolume > 0 ? 'Mute music volume' : 'Restore music volume'}
              className="text-[#A89F91] hover:text-[#F4EFE6] transition-colors cursor-pointer"
            >
              {musicVolume > 0 && musicEnabled ? (
                <Volume2 className="h-4 w-4 text-[#E5A93B]" />
              ) : (
                <VolumeX className="h-4 w-4 text-[#7D7468]" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={volumePct}
              onChange={(e) => onSetVolume(Number(e.target.value) / 100)}
              aria-label="Music volume"
              className="flex-1 accent-[#E5A93B] h-1.5 bg-[#26221E] rounded-lg cursor-pointer"
            />
            <span className="w-9 text-right font-mono-nums text-[11px] font-semibold text-[#D6CEC2]">
              {volumePct}%
            </span>
          </div>

          {/* Live Synced Lyrics Stage + Custom MP3 Loader */}
          <div className="rounded-md border border-[#3A332C] bg-[#1D1916] px-3.5 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border"
                  style={{
                    borderColor: activeCustomFile
                      ? '#2EA06B'
                      : activeSection === 'Chorus'
                        ? activeTrack.accentColor
                        : '#4A4138',
                    color: activeCustomFile
                      ? '#4ADE80'
                      : activeSection === 'Chorus'
                        ? activeTrack.accentColor
                        : '#D6CEC2',
                    backgroundColor: activeCustomFile
                      ? 'rgba(46,160,107,0.14)'
                      : activeSection === 'Chorus'
                        ? `${activeTrack.accentColor}18`
                        : '#151210',
                  }}
                >
                  {activeCustomFile ? 'CUSTOM MP3' : activeSection.toUpperCase()}
                </span>
                <span className="text-[11px] text-[#A89F91]">
                  {activeCustomFile
                    ? 'Playing your local song file'
                    : `Line ${activeLyricIdx + 1} of ${lyrics.length}`}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {!activeCustomFile && (
                  <button
                    type="button"
                    onClick={() => setShowAllLyrics((v) => !v)}
                    className="inline-flex items-center gap-1 rounded border border-[#3A332C] bg-[#26221E] px-2 py-0.5 text-[11px] font-semibold text-[#D6CEC2] hover:border-[#E5A93B]/50 hover:text-[#F4EFE6] transition-colors cursor-pointer"
                  >
                    <ScrollText className="h-3 w-3" />
                    <span>{showAllLyrics ? 'Live Line' : 'All Lyrics'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Load your own MP3, WAV, or OGG file onto this track"
                  className="inline-flex items-center gap-1 rounded border border-[#3A332C] bg-[#26221E] px-2 py-0.5 text-[11px] font-semibold text-[#D6CEC2] hover:border-[#E5A93B]/60 hover:text-[#F5C768] transition-colors cursor-pointer"
                >
                  <Upload className="h-3 w-3" />
                  <span>Load MP3</span>
                </button>

                {activeCustomFile && (
                  <button
                    type="button"
                    onClick={() => dungeonMusic.clearCustomAudioForTrack(activeTrack.id)}
                    title="Switch back to built-in Dungeon Song"
                    className="inline-flex items-center gap-1 rounded border border-[#52473D] bg-[#26221E] px-2 py-0.5 text-[11px] font-semibold text-[#F5C768] hover:bg-[#322A22] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Built-in</span>
                  </button>
                )}
              </div>
            </div>

            {activeCustomFile ? (
              <div className="flex items-center gap-2 py-1 text-xs text-[#D6CEC2]">
                <FileAudio className="h-4 w-4 text-[#4ADE80] shrink-0" />
                <span className="truncate">{activeCustomFile}</span>
              </div>
            ) : showAllLyrics ? (
              <div className="max-h-36 overflow-y-auto space-y-1 pr-1 pt-0.5">
                {lyrics.map((line, idx) => {
                  const isCurrent = idx === activeLyricIdx;
                  const isChorusStart = idx === 4;
                  return (
                    <React.Fragment key={idx}>
                      {idx === 0 && (
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[#8C8377] pt-0.5">
                          Verse
                        </div>
                      )}
                      {isChorusStart && (
                        <div
                          className="text-[10px] font-bold uppercase tracking-wider pt-1.5"
                          style={{ color: activeTrack.accentColor }}
                        >
                          Chorus
                        </div>
                      )}
                      <div
                        className={`text-xs leading-snug rounded px-2 py-1 transition-colors ${
                          isCurrent
                            ? 'bg-[#2B241C] font-semibold text-[#F5C768]'
                            : 'text-[#A89F91]'
                        }`}
                      >
                        {line}
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-1 py-0.5">
                {prevLine && (
                  <p className="text-[11px] text-[#7D7468] truncate">{prevLine}</p>
                )}
                <p
                  className="text-sm font-semibold leading-snug pl-2.5 border-l-2"
                  style={{
                    borderColor: activeTrack.accentColor,
                    color: musicEnabled ? '#F5C768' : '#D6CEC2',
                  }}
                >
                  {currentLine}
                </p>
                {nextLine && (
                  <p className="text-[11px] text-[#8C8377] truncate">{nextLine}</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 10-Track Playlist */}
        <div className="flex-1 overflow-y-auto p-4 space-y-1.5">
          {DUNGEON_MUSIC_TRACKS.map((track) => {
            const isSelected = track.id === activeTrack.id;
            const customName = musicSnap.customAudioNames[track.id];
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => onSelectTrack(track.id)}
                className={`w-full rounded-md border px-3 py-2 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#E5A93B] bg-[#29231D]'
                    : 'border-[#3A332C] bg-[#221E1A] hover:border-[#52473D] hover:bg-[#26221E]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="h-7 w-7 shrink-0 rounded flex items-center justify-center font-mono-nums text-xs font-bold border"
                    style={{
                      borderColor: isSelected ? track.accentColor : '#3A332C',
                      backgroundColor: isSelected ? `${track.accentColor}22` : '#171412',
                      color: isSelected ? track.accentColor : '#A89F91',
                    }}
                  >
                    {String(track.number).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#F4EFE6]">
                      <span className="truncate">{track.title}</span>
                      {customName && (
                        <span className="shrink-0 text-[10px] font-semibold text-[#4ADE80]">
                          MP3
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#A89F91] truncate">
                      {customName ? customName : track.mood}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden sm:inline font-mono-nums text-[10px] text-[#9A9184]">
                    {track.bpm} BPM
                  </span>
                  {isSelected ? (
                    <span
                      className="text-[10px] font-bold uppercase tracking-wide whitespace-nowrap"
                      style={{ color: musicEnabled ? track.accentColor : '#A89F91' }}
                    >
                      {musicEnabled ? 'Playing' : 'Paused'}
                    </span>
                  ) : (
                    <Play className="h-3.5 w-3.5 text-[#7D7468]" />
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
