import React, { useState } from 'react';
import PageHeader from '../../components/PageHeader';
import EmptyState from '../../components/EmptyState';
import TabLoadingState from '../../components/TabLoadingState';
import { errorText } from './driveApi';
import { ROOT_ID } from './driveUtils';
import { useDriveStatus } from './useDriveStatus';
import { Banner, Icon, SECONDARY } from './driveUi';
import SetupSteps, { AccountActions } from './SetupSteps';
import FileBrowser from './FileBrowser';

export interface DriveViewProps {
  onNavigate: (route: string) => void;
  onBack?: () => void;
}

export default function DriveView({ onBack }: DriveViewProps) {
  const { status, error, apply, refresh } = useDriveStatus();
  const [folderId, setFolderId] = useState(ROOT_ID);

  const problem = error ? errorText(error) : null;
  const retry = <button type="button" className={SECONDARY} onClick={() => void refresh()}>Try again</button>;
  const waiting = status?.phase === 'connecting' || status?.phase === 'offline';
  // The file list is kept on this computer, so it stays visible without Telegram.
  const showFiles = status?.drive && (status.phase === 'ready' || waiting);

  if (status && showFiles) {
    return (
      <div className="w-full py-1 flex flex-col gap-4">
        <FileBrowser
          key={status.drive!.title + (status.account?.name || '')}
          status={status}
          onStatus={apply}
          onRefresh={refresh}
          onBack={onBack}
          folderId={folderId}
          onFolder={setFolderId}
          reachable={!problem && status.phase === 'ready'}
          notice={
            problem ? (
              <Banner warn action={retry}>{problem}</Banner>
            ) : waiting ? (
              <Banner warn action={retry}>
                {status.message || (status.phase === 'offline' ? 'Telegram is not reachable. You can look through your files, but not open or change them.' : 'Connecting to Telegram…')}
              </Banner>
            ) : null
          }
        />
      </div>
    );
  }

  return (
    <div className="w-full py-1 flex flex-col gap-4">
      <PageHeader title="Drive" subtitle="Your own Telegram account as file storage" icon={<Icon name="cloud" className="w-5 h-5 text-zinc-200" />} onBack={onBack} />
      {problem && status && <Banner warn action={retry}>{problem}</Banner>}
      {!status ? (
        problem ? (
          <EmptyState title="Drive is not available" description={problem} actionLabel="Try again" onAction={() => void refresh()} />
        ) : (
          <TabLoadingState title="Opening Drive" subtitle="Checking your Telegram connection" />
        )
      ) : status.phase === 'connecting' ? (
        <TabLoadingState title="Connecting to Telegram" subtitle={status.message || 'This takes a few seconds'} />
      ) : status.phase === 'offline' ? (
        <div className="flex flex-col items-center gap-4">
          <div className="w-full">
            <EmptyState title="Telegram is not reachable" description={status.message || 'Check your internet connection. Drive keeps trying by itself.'} actionLabel="Try again" onAction={() => void refresh()} />
          </div>
          <AccountActions status={status} onStatus={apply} />
        </div>
      ) : (
        <SetupSteps status={status} onStatus={apply} onRefresh={() => void refresh()} />
      )}
    </div>
  );
}
