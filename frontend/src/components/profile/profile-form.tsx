import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getTodayDate, MIN_CALENDAR_YEAR } from "@/lib/date";
import { INTERESTS } from "@/lib/interests";
import { clearProfileDraft, saveProfileDraft } from "@/lib/profile-draft";
import type { ProfileDraft } from "@/lib/profile-draft";
import {
  PROFILE_NAME_MAX_LENGTH,
  PROFILE_NAME_MIN_LENGTH,
  validateProfile,
} from "@/lib/profile-validation";
import type { Profile, ProfileErrors } from "@/lib/profile-validation";
import { useProfileStore } from "@/stores/profile-store";

export type ProfileFormProps = {
  initialDraft?: Profile;
  onSuccess: () => void;
  onCancel: () => void;
} & (
  | { mode: "create"; initialValues?: never }
  | { mode: "edit"; initialValues: Profile }
);

export function ProfileForm(props: ProfileFormProps) {
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const interestsRef = useRef<HTMLButtonElement>(null);
  const saveProfile = useProfileStore((state) => state.saveProfile);
  const [values, setValues] = useState<Profile>(() =>
    props.initialDraft
      ? { ...props.initialDraft, interests: [...props.initialDraft.interests] }
      : props.mode === "edit"
        ? {
            ...props.initialValues,
            interests: [...props.initialValues.interests],
          }
        : { name: "", birthDate: "", interests: [] },
  );
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [draftError, setDraftError] = useState<string | null>(null);
  const latestDraft = useRef<ProfileDraft>({ mode: props.mode, values });
  const dirtyDraft = useRef(false);
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushDraft = useCallback((showError = true) => {
    if (draftTimer.current !== null) {
      clearTimeout(draftTimer.current);
      draftTimer.current = null;
    }
    if (!dirtyDraft.current) return;
    const error = saveProfileDraft(latestDraft.current);
    if (error === null) dirtyDraft.current = false;
    if (showError) setDraftError(error);
  }, []);

  useEffect(() => {
    const flush = () => flushDraft(false);
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("beforeunload", flush);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("beforeunload", flush);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", handleVisibility);
      flush();
    };
  }, [flushDraft]);

  function discardDraft(): boolean {
    if (draftTimer.current !== null) {
      clearTimeout(draftTimer.current);
      draftTimer.current = null;
    }
    const error = clearProfileDraft();
    if (error === null) dirtyDraft.current = false;
    setDraftError(error);
    return error === null;
  }

  function updateField<K extends keyof Profile>(field: K, value: Profile[K]) {
    const next = { ...values, [field]: value };
    setValues(next);
    latestDraft.current = { mode: props.mode, values: next };
    dirtyDraft.current = true;
    if (draftTimer.current !== null) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => flushDraft(), 500);
    const result = validateProfile(next);
    setErrors((previous) => ({
      ...previous,
      profile: undefined,
      [field]: result.success === false ? result.errors[field] : undefined,
    }));
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateProfile(values);
    if (validation.success === false) {
      setErrors(validation.errors);
      if (validation.errors.name) nameRef.current?.focus();
      else if (validation.errors.birthDate) dateRef.current?.focus();
      else if (validation.errors.interests) interestsRef.current?.focus();
      return;
    }
    const result = saveProfile(validation.profile);
    if (result.success === false) {
      setErrors(result.errors);
      flushDraft();
      return;
    }
    if (discardDraft()) props.onSuccess();
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="flex min-w-0 flex-col gap-3"
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-name`}>Имя</Label>
        <Input
          ref={nameRef}
          id={`${id}-name`}
          name="name"
          autoComplete="given-name"
          required
          value={values.name}
          onChange={(event) => updateField("name", event.target.value)}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={`${id}-name-hint${errors.name ? ` ${id}-name-error` : ""}`}
          className="min-h-11"
        />
        <p id={`${id}-name-hint`} className="text-xs text-muted-foreground">
          От {PROFILE_NAME_MIN_LENGTH} до {PROFILE_NAME_MAX_LENGTH} символов,
          без крайних пробелов.
        </p>
        <p
          id={`${id}-name-error`}
          role="alert"
          className="min-h-5 text-sm leading-5 text-destructive"
        >
          {errors.name}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-birth-date`}>Дата рождения</Label>
        <Input
          ref={dateRef}
          id={`${id}-birth-date`}
          type="date"
          name="birthDate"
          autoComplete="bday"
          min={`${MIN_CALENDAR_YEAR}-01-01`}
          max={getTodayDate()}
          required
          value={values.birthDate}
          onChange={(event) => updateField("birthDate", event.target.value)}
          aria-invalid={Boolean(errors.birthDate)}
          aria-describedby={
            errors.birthDate ? `${id}-birth-date-error` : undefined
          }
          className="min-h-11"
        />
        <p
          id={`${id}-birth-date-error`}
          role="alert"
          className="min-h-5 text-sm leading-5 text-destructive"
        >
          {errors.birthDate}
        </p>
      </div>
      <fieldset
        aria-describedby={`${id}-interests-hint${errors.interests ? ` ${id}-interests-error` : ""}`}
        className="flex min-w-0 flex-col gap-3"
      >
        <legend className="pb-2 text-sm font-medium">Интересы</legend>
        <p
          id={`${id}-interests-hint`}
          className="text-xs text-muted-foreground"
        >
          Выберите хотя бы один интерес.
        </p>
        <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
          {INTERESTS.map((interest, index) => (
            <Label
              key={interest.id}
              htmlFor={`${id}-${interest.id}`}
              className="min-h-5 cursor-pointer rounded-md border p-3 leading-snug has-data-[state=checked]:border-primary has-data-[state=checked]:bg-accent"
            >
              <Checkbox
                ref={index === 0 ? interestsRef : undefined}
                id={`${id}-${interest.id}`}
                name="interests"
                value={interest.id}
                checked={values.interests.includes(interest.id)}
                onCheckedChange={(checked) =>
                  updateField(
                    "interests",
                    checked === true
                      ? [...values.interests, interest.id]
                      : values.interests.filter(
                          (value) => value !== interest.id,
                        ),
                  )
                }
                aria-invalid={Boolean(errors.interests)}
                aria-describedby={
                  errors.interests ? `${id}-interests-error` : undefined
                }
              />
              {interest.label}
            </Label>
          ))}
        </div>
        <p
          id={`${id}-interests-error`}
          role="alert"
          className="min-h-5 text-sm leading-5 text-destructive"
        >
          {errors.interests}
        </p>
      </fieldset>
      <p role="alert" className="min-h-5 text-sm leading-5 text-destructive">
        {errors.profile || errors.storage || draftError}
      </p>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            if (discardDraft()) props.onCancel();
          }}
          className="min-h-11"
        >
          Отмена
        </Button>
        <Button type="submit" className="min-h-11">
          {props.mode === "create" ? "Создать профиль" : "Сохранить изменения"}
        </Button>
      </div>
    </form>
  );
}
