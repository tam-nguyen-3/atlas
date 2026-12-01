import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import type { City, CompleteOnboarding, Profile } from "@atlas/shared";
import { useServices } from "./lib/app-context";
import { safeReturnTo } from "./lib/auth-validation";
import { rememberCity } from "./lib/city";
import { formatCityTime, greetingFor, useMinuteClock } from "./lib/city-time";
import { errorMessage, isCancellation } from "./lib/errors";
import {
  classFormSchema,
  welcomeDestination,
} from "./lib/onboarding-validation";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { RequestState } from "./components/ui/request-state";

type CityChoice = Pick<City, "slug" | "name" | "country" | "timezone">;
type Step = "class" | "city" | "welcome";

function Welcome({
  profile,
  onExplore,
}: {
  profile: Profile;
  onExplore: (citySlug: string) => void;
}) {
  const now = useMinuteClock();
  const city = profile.currentCity!;
  const time = formatCityTime(now, city.timezone);
  return (
    <>
      <p className="muted onboarding-welcome-line">
        {time &&
          `It’s ${time} in ${city.name} — ${greetingFor(now, city.timezone).toLowerCase()}.`}
      </p>
      <p className="muted auth-intro">
        Atlas will open on {city.name} for you. You can change your rotation
        city anytime in My profile.
      </p>
      <Button
        type="button"
        className="auth-submit"
        onClick={() => onExplore(city.slug)}
      >
        Start exploring {city.name}
      </Button>
    </>
  );
}

export function OnboardingFlow({
  displayName,
  cities,
  save,
  onExplore,
  onSignOut,
}: {
  displayName: string;
  cities: readonly CityChoice[];
  save: (values: CompleteOnboarding) => Promise<Profile>;
  onExplore: (citySlug: string) => void;
  onSignOut: () => void;
}) {
  const [step, setStep] = useState<Step>("class");
  const [cohortText, setCohortText] = useState("");
  const [cohort, setCohort] = useState<string | null>(null);
  const [cohortError, setCohortError] = useState(false);
  const [citySlug, setCitySlug] = useState("");
  const [cityError, setCityError] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Profile>();
  const lock = useRef(false);
  const mounted = useRef(true);
  const heading = useRef<HTMLHeadingElement>(null);
  const classInput = useRef<HTMLInputElement>(null);
  const firstCity = useRef<HTMLInputElement>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  function continueFrom(value: string) {
    const result = classFormSchema.safeParse({ cohort: value });
    setCohortError(!result.success);
    if (!result.success) {
      classInput.current?.focus();
      return;
    }
    setCohort(result.data.cohort);
    setStep("city");
  }
  async function finish() {
    if (lock.current) return;
    if (!citySlug) {
      setCityError(true);
      firstCity.current?.focus();
      return;
    }
    lock.current = true;
    setBusy(true);
    setFailure(undefined);
    try {
      const profile = await save({ cohort, currentCitySlug: citySlug });
      if (!mounted.current) return;
      setSaved(profile);
      setStep("welcome");
    } catch (error) {
      if (mounted.current && !isCancellation(error)) setFailure(error);
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  const title =
    step === "class"
      ? `Nice to meet you, ${displayName}. Which class are you in?`
      : step === "city"
        ? "Where are you living this rotation?"
        : `Welcome to ${saved!.currentCity!.name}, ${saved!.displayName}.`;

  return (
    <section
      className="auth-panel onboarding"
      aria-labelledby="onboarding-heading"
    >
      <p className="eyebrow">WELCOME TO ATLAS</p>
      {step !== "welcome" && (
        <p className="onboarding-progress muted">
          Step {step === "class" ? 1 : 2} of 2
        </p>
      )}
      <h1 id="onboarding-heading" ref={heading} tabIndex={-1}>
        {title}
      </h1>
      {step === "class" && (
        <form
          noValidate
          className="onboarding-form"
          onSubmit={(event) => {
            event.preventDefault();
            continueFrom(cohortText);
          }}
        >
          <div className="form-field">
            <label htmlFor="onboarding-cohort">
              Class <span className="muted">(optional)</span>
            </label>
            <Input
              ref={classInput}
              id="onboarding-cohort"
              value={cohortText}
              onChange={(event) => setCohortText(event.target.value)}
              autoCapitalize="characters"
              maxLength={3}
              aria-invalid={cohortError}
              aria-describedby="onboarding-cohort-help"
            />
            <p
              id="onboarding-cohort-help"
              className={`field-help${cohortError ? " error-text" : ""}`}
            >
              {cohortError
                ? "Use M followed by two digits, for example M27."
                : "For example, M27."}
            </p>
          </div>
          <div className="onboarding-actions">
            <Button type="submit" className="auth-submit">
              Continue
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setCohortText("");
                continueFrom("");
              }}
            >
              Skip for now
            </Button>
          </div>
        </form>
      )}
      {step === "city" && (
        <form
          noValidate
          className="onboarding-form"
          onSubmit={(event) => {
            event.preventDefault();
            void finish();
          }}
        >
          <fieldset
            className="onboarding-cities"
            role="radiogroup"
            aria-label="Current rotation city"
            aria-required="true"
            disabled={busy}
            aria-describedby="onboarding-city-help"
            aria-invalid={cityError}
          >
            {cities.map((city, index) => (
              <label key={city.slug} className="onboarding-city">
                <input
                  ref={index === 0 ? firstCity : undefined}
                  type="radio"
                  name="currentCity"
                  value={city.slug}
                  checked={citySlug === city.slug}
                  onChange={() => {
                    setCitySlug(city.slug);
                    setCityError(false);
                  }}
                />
                <span>
                  {city.name} · {city.country}
                </span>
              </label>
            ))}
          </fieldset>
          <p
            id="onboarding-city-help"
            className={`field-help${cityError ? " error-text" : ""}`}
          >
            {cityError
              ? "Choose the city you’re living in."
              : "Atlas will open on this city. You can change it later."}
          </p>
          <div className="form-feedback">
            {failure !== undefined && (
              <p role="alert" className="error-text">
                {errorMessage(failure)}
              </p>
            )}
          </div>
          <div className="onboarding-actions">
            <Button type="submit" className="auth-submit" busy={busy}>
              Finish
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setFailure(undefined);
                setStep("class");
              }}
            >
              Back
            </Button>
          </div>
        </form>
      )}
      {step === "welcome" && saved && (
        <Welcome profile={saved} onExplore={onExplore} />
      )}
      {step !== "welcome" && (
        <p className="auth-switch">
          <button type="button" className="text-link" onClick={onSignOut}>
            Sign out
          </button>
        </p>
      )}
    </section>
  );
}

export function Onboarding() {
  const session = useServices();
  const navigate = useNavigate();
  const returnTo = useRouterState({
    select: (state) =>
      safeReturnTo((state.location.search as { returnTo?: unknown }).returnTo),
  });
  const profile = useQuery({ ...session.meOptions, enabled: false }).data!;
  const [signOutFailure, setSignOutFailure] = useState<unknown>();
  const cities = useQuery({
    queryKey: ["cities", profile.id],
    queryFn: ({ signal }) => session.api.getCities(signal),
  });
  if (cities.isError)
    return (
      <RequestState
        error={cities.error}
        retry={() => {
          void cities.refetch();
        }}
      />
    );
  if (!cities.data) return <RequestState pendingLabel="Loading your cities…" />;
  return (
    <>
      <OnboardingFlow
        displayName={profile.displayName}
        cities={cities.data}
        save={async (values) => {
          const { queryClient, meOptions } = session;
          await queryClient.cancelQueries({ queryKey: meOptions.queryKey });
          const updated = await session.api.completeOnboarding(values);
          await queryClient.cancelQueries({ queryKey: meOptions.queryKey });
          if (queryClient.getQueryData(meOptions.queryKey)?.id === updated.id)
            queryClient.setQueryData(meOptions.queryKey, updated);
          rememberCity(values.currentCitySlug);
          return updated;
        }}
        onExplore={(citySlug) => {
          void navigate({
            href: welcomeDestination(returnTo, citySlug),
            replace: true,
          });
        }}
        onSignOut={() => {
          setSignOutFailure(undefined);
          session.signOut().catch(setSignOutFailure);
        }}
      />
      {signOutFailure !== undefined && (
        <p role="alert" className="error-text onboarding-signout-error">
          {errorMessage(signOutFailure)} Try signing out again.
        </p>
      )}
    </>
  );
}
