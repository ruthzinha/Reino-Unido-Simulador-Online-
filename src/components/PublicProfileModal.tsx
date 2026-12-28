import React, { useRef } from 'react';
import type {
  AgoraPost,
  BarExam,
  Bill,
  Citizen,
  Company,
  Election,
  GameSnapshot,
  IncorporationCertificate,
  NotaryDocument,
  PropertyRentalListing,
  WorldState,
} from '../types/game';
import { UnifiedProfileView, type UnifiedProfileTab } from './UnifiedProfileView';

interface PublicProfileModalProps {
  citizen: Citizen | null;
  me?: Citizen | null;
  citizens?: Citizen[];
  world: WorldState;
  elections?: Election[];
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
  elections = [],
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
  const treeFocusRef = useRef<{ userId: string; tab: UnifiedProfileTab } | null>(null);

  if (!citizen) {
    treeFocusRef.current = null;
    return null;
  }

  const isMe = me?.userId === citizen.userId;
  const isFollowing = Boolean(me?.followingIds?.includes(citizen.userId));
  const initialTab: UnifiedProfileTab =
    treeFocusRef.current?.userId === citizen.userId ? treeFocusRef.current.tab : 'posts';

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F1A3B]/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-w-2xl w-full max-h-[92vh] overflow-y-auto rounded-3xl bg-[#0f172a] border border-[#D4AF37]/40 text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <UnifiedProfileView
          key={citizen.userId}
          citizen={citizen}
          isMe={isMe}
          me={me}
          citizens={citizens}
          world={world}
          elections={elections}
          posts={posts}
          companies={companies}
          notaryDocs={notaryDocs}
          incorporationCertificates={incorporationCertificates}
          barExams={barExams}
          propertyRentals={propertyRentals}
          variant="modal"
          initialTab={initialTab}
          isFollowing={isFollowing}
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
          onSelectFamilyMember={(target) => {
            treeFocusRef.current = { userId: target.userId, tab: 'family' };
            onOpenProfile?.(target);
          }}
          sessionToken={sessionToken}
          onSnapshot={onSnapshot}
          onNotify={onNotify}
        />
      </div>
    </div>
  );
}
