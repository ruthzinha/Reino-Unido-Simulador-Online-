import React, { useRef, useState } from 'react';
import type {
  AgoraPost,
  BarExam,
  Bill,
  Citizen,
  Company,
  GameSnapshot,
  IncorporationCertificate,
  NotaryDocument,
  PropertyRentalListing,
  WorldState,
} from '../types/game';
import { updateCitizenCover } from '../services/worldService';
import { resizeCoverToDataUrl } from '../utils/imageUpload';
import { UnifiedProfileView } from './UnifiedProfileView';

interface PublicProfileModalProps {
  citizen: Citizen | null;
  me?: Citizen | null;
  citizens?: Citizen[];
  world: WorldState;
  bills: Bill[];
  posts?: AgoraPost[];
  companies?: Company[];
  notaryDocs?: NotaryDocument[];
  incorporationCertificates?: IncorporationCertificate[];
  barExams?: BarExam[];
  propertyRentals?: PropertyRentalListing[];
  sessionToken?: string | null;
  onClose: () => void;
  onToggleFollow?: (targetId: string) => void;
  onEditProfile?: () => void;
  onOpenDirectMessage?: (target: Citizen) => void;
  onOpenProfile?: (target: Citizen) => void;
  onSnapshot?: (snap: GameSnapshot) => void;
  onNotify?: (msg: string) => void;
}

export function PublicProfileModal({
  citizen,
  me,
  citizens = [],
  world,
  bills: _bills,
  posts = [],
  companies = [],
  notaryDocs = [],
  incorporationCertificates = [],
  barExams = [],
  propertyRentals = [],
  sessionToken = null,
  onClose,
  onToggleFollow,
  onEditProfile,
  onOpenDirectMessage,
  onOpenProfile,
  onSnapshot,
  onNotify,
}: PublicProfileModalProps) {
  const [uploadingCover, setUploadingCover] = useState(false);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  if (!citizen) return null;

  const isMe = me?.userId === citizen.userId;
  const isFollowing = Boolean(me?.followingIds?.includes(citizen.userId));

  async function handleCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingCover(true);
    try {
      const dataUrl = await resizeCoverToDataUrl(file, 800, 300, 0.82);
      const next = await updateCitizenCover(dataUrl, sessionToken);
      onSnapshot?.(next);
      onNotify?.('Capa do perfil atualizada e salva permanentemente!');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Erro ao atualizar imagem de capa.');
    } finally {
      setUploadingCover(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F1A3B]/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-w-2xl w-full max-h-[92vh] overflow-y-auto rounded-3xl bg-[#121F46] border border-[#D4AF37]/40 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {isMe && (
          <input
            ref={coverInputRef}
            type="file"
            accept="image/*"
            onChange={handleCoverUpload}
            className="hidden"
          />
        )}
        <UnifiedProfileView
          key={citizen.userId}
          citizen={citizen}
          isMe={isMe}
          me={me}
          citizens={citizens}
          world={world}
          posts={posts}
          companies={companies}
          notaryDocs={notaryDocs}
          incorporationCertificates={incorporationCertificates}
          barExams={barExams}
          propertyRentals={propertyRentals}
          variant="modal"
          initialTab="posts"
          isFollowing={isFollowing}
          uploadingCover={uploadingCover}
          onTriggerCoverUpload={isMe ? () => coverInputRef.current?.click() : undefined}
          onClose={onClose}
          onEditProfile={
            isMe && onEditProfile
              ? () => {
                  onClose();
                  onEditProfile();
                }
              : undefined
          }
          onToggleFollow={!isMe ? onToggleFollow : undefined}
          onOpenDirectMessage={
            !isMe && onOpenDirectMessage
              ? (target) => {
                  onClose();
                  onOpenDirectMessage(target);
                }
              : undefined
          }
          onOpenProfile={onOpenProfile}
          sessionToken={sessionToken}
          onSnapshot={onSnapshot}
          onNotify={onNotify}
        />
      </div>
    </div>
  );
}
