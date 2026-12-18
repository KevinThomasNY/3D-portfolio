import {
  lazy,
  Suspense,
  useState,
  useRef,
  type Dispatch,
  type FormEvent,
  type SetStateAction,
} from "react";
import emailjs from "@emailjs/browser";
import useElementVisibility from "../hooks/useElementVisibility";
import useMediaQuery from "../hooks/useMediaQuery";
import type { ThemeProps } from "../types";
import { LAZY_SCENE_ROOT_MARGIN, MEDIA_QUERY } from "../constants";

interface FloatingField {
  name: string;
  label: string;
  type: "text" | "email";
  value: string;
  setValue: Dispatch<SetStateAction<string>>;
}

const Mail = lazy(() => import("./canvas/Mail"));

export default function Contact({ theme }: ThemeProps) {
  const form = useRef<HTMLFormElement>(null);
  const [contactRef, isContactVisible] = useElementVisibility(
    LAZY_SCENE_ROOT_MARGIN
  );
  const isTwoColumnLayout = useMediaQuery(MEDIA_QUERY.Large);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const floatingFields: FloatingField[] = [
    { name: "name", label: "Name", type: "text", value: name, setValue: setName },
    {
      name: "email",
      label: "Email",
      type: "email",
      value: email,
      setValue: setEmail,
    },
  ];

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name || !email || !message) {
      setError("Please fill all values.");
      return;
    }

    setIsSubmitting(true);
    setSuccess(null);
    setError("");

    try {
      await emailjs.sendForm(
        import.meta.env.VITE_SERVICE_ID,
        import.meta.env.VITE_TEMPLATE_ID,
        form.current!,
        import.meta.env.VITE_PUBLIC_KEY
      );
      setName("");
      setEmail("");
      setMessage("");
      setSuccess(true);
    } catch (submissionError) {
      console.error(submissionError);
      setSuccess(false);
      setError("Your message could not be sent. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div ref={contactRef} className="contact-container mx-auto max-w-7xl">
      <div className="overlay">
        <h1 className="pb-2">Contact Me</h1>
        <form ref={form} onSubmit={handleSubmit}>
          {floatingFields.map(({ name, label, type, value, setValue }) => {
            const id = `floating_${name}`;

            return (
              <div key={name} className="group relative z-0 mb-6 w-full">
                <input
                  type={type}
                  name={name}
                  id={id}
                  className="peer block w-full appearance-none border-0 border-b-2 border-white bg-transparent px-0 py-2.5 text-lg text-white focus:border-dark-green focus:outline-none focus:ring-0"
                  placeholder=" "
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
                <label
                  htmlFor={id}
                  className="absolute top-3 -z-10 origin-[0] -translate-y-6 scale-75 transform text-lg text-white duration-300 peer-placeholder-shown:translate-y-0 peer-placeholder-shown:scale-100 peer-focus:left-0 peer-focus:-translate-y-6 peer-focus:scale-75 peer-focus:font-medium peer-focus:text-accent-green"
                >
                  {label}
                </label>
              </div>
            );
          })}
          <div className="group relative z-0 mb-6 w-full">
            <label
              htmlFor="message"
              className="mb-2 block text-lg font-medium text-white"
            >
              Message
            </label>
            <textarea
              id="message"
              name="message"
              rows={5}
              className="block w-full rounded-lg border border-gray-300 bg-white p-2.5 text-lg text-black focus:border-dark-green focus:ring-dark-green dark:border-gray-600 dark:bg-dark-bg  dark:text-white dark:placeholder-gray-400"
              placeholder=""
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="mb-4 w-full rounded-lg bg-accent-green px-5 py-2.5 text-center text-lg font-medium text-white hover:bg-dark-green focus:outline-none focus:ring-4 focus:ring-blue-200 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {isSubmitting ? "Sending..." : "Submit"}
          </button>
          <br />
          <p className="text-red-500">{error}</p>
          {success && (
            <span className="text-lg text-accent-green">
              {" "}
              Thank you for contacting me. Your message has been sent
              successfully.
            </span>
          )}
        </form>
      </div>
      {isTwoColumnLayout && isContactVisible && (
        <Suspense fallback={null}>
          <Mail theme={theme} />
        </Suspense>
      )}
    </div>
  );
}
