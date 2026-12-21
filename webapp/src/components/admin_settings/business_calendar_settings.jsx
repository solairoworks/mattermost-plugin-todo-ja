// Added in this fork: the System Console setting of the business calendar used by the due date
// shortcut buttons: the closed weekdays, what "week end" means and the holiday list.

import React, {useState} from 'react';
import PropTypes from 'prop-types';

import {useTranslate} from '../../i18n';
import {WEEK_END_RULES} from '../../due_shortcuts';

import SettingLayout from './setting_layout';
import {formatHolidayText, parseBusinessCalendar, parseHolidayText, serializeBusinessCalendar} from './setting_values';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];

export default function BusinessCalendarSettings({id, value, disabled, setByEnv, onChange}) {
    const t = useTranslate();
    const calendar = parseBusinessCalendar(value);
    const isDisabled = Boolean(disabled || setByEnv);

    // The text is kept as typed, so that a line being typed is not dropped. Only the lines that
    // can be read are saved.
    const [holidayText, setHolidayText] = useState(() => formatHolidayText(calendar.holidays));
    const {holidays, invalidLines} = parseHolidayText(holidayText);

    const update = (changes) => onChange(id, serializeBusinessCalendar({...calendar, ...changes}));

    const toggleWeekday = (weekday, closed) => {
        const set = new Set(calendar.closedWeekdays);
        if (closed) {
            set.add(weekday);
        } else {
            set.delete(weekday);
        }
        update({closedWeekdays: [0, 1, 2, 3, 4, 5, 6].filter((d) => set.has(d))});
    };

    const changeHolidays = (text) => {
        setHolidayText(text);
        update({holidays: parseHolidayText(text).holidays});
    };

    return (
        <SettingLayout
            id={id}
            label={t('todo.admin.business_calendar.label')}
            helpText={t('todo.admin.business_calendar.help')}
            setByEnv={setByEnv}
            asFieldset={true}
        >
            <div className='todo-admin-calendar'>
                <div className='todo-admin-calendar__title'>{t('todo.admin.business_calendar.closed_weekdays')}</div>
                <div className='todo-admin-calendar__weekdays'>
                    {WEEKDAYS.map((weekday) => (
                        <label
                            key={weekday}
                            className='todo-admin-calendar__weekday'
                        >
                            <input
                                type='checkbox'
                                checked={calendar.closedWeekdays.includes(weekday)}
                                disabled={isDisabled}
                                onChange={(e) => toggleWeekday(weekday, e.target.checked)}
                            />
                            <span>{t(`todo.admin.business_calendar.weekday.${weekday}`)}</span>
                        </label>
                    ))}
                </div>

                <label
                    className='todo-admin-calendar__title'
                    htmlFor={`${id}-week-end`}
                >
                    {t('todo.admin.business_calendar.week_end')}
                </label>
                <select
                    id={`${id}-week-end`}
                    className='form-control todo-admin-calendar__select'
                    value={calendar.weekEnd}
                    disabled={isDisabled}
                    onChange={(e) => update({weekEnd: e.target.value})}
                >
                    {WEEK_END_RULES.map((rule) => (
                        <option
                            key={rule}
                            value={rule}
                        >
                            {t(`todo.admin.business_calendar.week_end.${rule}`)}
                        </option>
                    ))}
                </select>

                <label
                    className='todo-admin-calendar__title'
                    htmlFor={`${id}-holidays`}
                >
                    {t('todo.admin.business_calendar.holidays')}
                </label>
                <textarea
                    id={`${id}-holidays`}
                    className='form-control todo-admin-calendar__holidays'
                    rows={10}
                    value={holidayText}
                    placeholder={t('todo.admin.business_calendar.holidays_placeholder')}
                    disabled={isDisabled}
                    onChange={(e) => changeHolidays(e.target.value)}
                />
                <div className='todo-admin-calendar__status'>
                    {t('todo.admin.business_calendar.holidays_count', {n: holidays.length})}
                </div>
                {invalidLines.length > 0 && (
                    <div
                        className='todo-admin-calendar__invalid'
                        role='alert'
                    >
                        {t('todo.admin.business_calendar.holidays_invalid', {lines: invalidLines.join(', ')})}
                    </div>
                )}
            </div>
        </SettingLayout>
    );
}

BusinessCalendarSettings.propTypes = {
    id: PropTypes.string.isRequired,
    value: PropTypes.any,
    disabled: PropTypes.bool,
    setByEnv: PropTypes.bool,
    onChange: PropTypes.func.isRequired,
};
