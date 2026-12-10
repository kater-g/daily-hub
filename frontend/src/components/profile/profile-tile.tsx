import { useState } from "react";
import { UserRound } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { Title } from "@/components/shared/title";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { calculateAge } from "@/lib/age";
import { INTERESTS } from "@/lib/interests";
import { readProfileDraft } from "@/lib/profile-draft";
import type { Profile } from "@/lib/profile-validation";
import { getZodiacSign } from "@/lib/zodiac";
import { useProfileStore } from "@/stores/profile-store";
import { useStorageStatusStore } from "@/stores/storage-status-store";
import { ProfileForm } from "./profile-form";
import type { ProfileFormProps } from "./profile-form";

export function ProfileTile() {
  const profile = useProfileStore((state) => state.profile);
  const storageError = useStorageStatusStore((state) => state.error);
  const [initialDraft] = useState(readProfileDraft);
  const [activeDraft, setActiveDraft] = useState(initialDraft.draft);
  const [draftReadError, setDraftReadError] = useState(initialDraft.error);
  const [open, setOpen] = useState(Boolean(initialDraft.draft));
  // Режим и начальные данные фиксируются на время открытия формы.
  const [initialProfile, setInitialProfile] = useState<Profile | null>(
    initialDraft.draft
      ? initialDraft.draft.mode === "edit"
        ? initialDraft.draft.values
        : null
      : profile,
  );
  function prepareForm() {
    const restored = readProfileDraft();
    setActiveDraft(restored.draft);
    setDraftReadError(restored.error);
    setInitialProfile(
      restored.draft
        ? restored.draft.mode === "edit"
          ? restored.draft.values
          : null
        : profile,
    );
  }
  function finishForm() {
    setActiveDraft(null);
    setDraftReadError(null);
    setOpen(false);
  }
  const formProps: ProfileFormProps = {
    ...(initialProfile
      ? { mode: "edit", initialValues: initialProfile }
      : { mode: "create" }),
    initialDraft: activeDraft?.values,
    onSuccess: finishForm,
    onCancel: finishForm,
  };
  const action = (
    <DialogTrigger asChild>
      <Button type="button" variant="secondary" onClick={prepareForm}>
        {profile ? "Редактировать профиль" : "Заполнить профиль"}
      </Button>
    </DialogTrigger>
  );
  const age = profile ? calculateAge(profile.birthDate) : null;
  const zodiac = profile ? getZodiacSign(profile.birthDate) : null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Card
        role="region"
        aria-labelledby="profile-title"
        className="dashboard-tile dashboard-tile--profile"
      >
        <CardHeader className="flex flex-row items-center gap-3">
          <UserRound
            className="size-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <Title id="profile-title">Профиль</Title>
        </CardHeader>
        <CardContent className="flex min-w-0 flex-1 flex-col justify-center gap-4">
          {profile ? (
            <>
              <Title as="h3" className="text-xl wrap-anywhere">
                {profile.name}
              </Title>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Дата рождения</dt>
                <dd>{profile.birthDate.split("-").reverse().join(".")}</dd>
                <dt className="text-muted-foreground">Возраст</dt>
                <dd>{age ?? "—"}</dd>
                <dt className="text-muted-foreground">Знак зодиака</dt>
                <dd>{zodiac?.label ?? "—"}</dd>
              </dl>
              <div className="flex flex-wrap gap-2">
                {INTERESTS.filter((interest) =>
                  profile.interests.includes(interest.id),
                ).map((interest) => (
                  <Badge key={interest.id} variant="secondary">
                    {interest.label}
                  </Badge>
                ))}
                {profile.interests.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    Интересы пока не выбраны.
                  </p>
                )}
              </div>
              <div>{action}</div>
            </>
          ) : (
            <EmptyState
              icon={UserRound}
              title="Давайте познакомимся"
              description="Ваши данные и интересы."
              action={action}
            />
          )}
          {(storageError || draftReadError) && (
            <p
              role="alert"
              className="text-sm leading-relaxed text-destructive"
            >
              {storageError || draftReadError}
            </p>
          )}
        </CardContent>
      </Card>
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card sm:max-w-xl"
      >
        <DialogHeader>
          <DialogTitle>
            {initialProfile ? "Редактирование профиля" : "Создание профиля"}
          </DialogTitle>
          <DialogDescription>
            Укажите имя, дату рождения и интересы. Все поля обязательны.
          </DialogDescription>
        </DialogHeader>
        <ProfileForm key={initialProfile ? "edit" : "create"} {...formProps} />
      </DialogContent>
    </Dialog>
  );
}
